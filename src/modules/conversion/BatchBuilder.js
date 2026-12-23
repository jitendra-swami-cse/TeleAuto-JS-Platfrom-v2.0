const Link = require("../../models/Link");
const ConversionBatch = require("../../models/ConversionBatch");
const ConfigManager = require("../../core/config/ConfigManager");
const ConverterSender = require("./ConverterSender");

class BatchBuilder {
  constructor() {
    this.intervalId = null;
    this.isRunning = false;
    this.startedAt = null;
  }

  start() {
    if (this.intervalId) return;
    // Run periodically based on config (default 15 seconds)
    const intervalMs = (ConfigManager.appConfig.pollInterval || 15) * 1000;
    this.startedAt = new Date();
    this.intervalId = setInterval(() => this.run(), intervalMs);
    console.log(
      `[BatchBuilder] 🔄 Started polling for pending links every ${intervalMs / 1000} seconds.`,
    );
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  async run() {
    if (this.isRunning) return;
    this.isRunning = true;
    try {
      await this.buildBatch();
    } catch (err) {
      console.error("[BatchBuilder] ❌ Error:", err.message);
    } finally {
      this.isRunning = false;
    }
  }

  async buildBatch() {
    // 1. Concurrency Lock: Ensure we don't spam the bot with simultaneous batches
    const activeBatch = await ConversionBatch.findOne({
      status: { $in: ["CREATED", "SENT"] },
    });

    if (activeBatch) {
      if (activeBatch.status === 'CREATED' && (!activeBatch.retryAt || activeBatch.retryAt <= new Date())) {
        const retryLinks = await Link.find({ _id: { $in: activeBatch.linkIds } });
        if (retryLinks.length > 0) {
          console.log(`[BatchBuilder] Retrying created batch ${activeBatch._id}.`);
          await ConverterSender.sendBatch(activeBatch, retryLinks);
        }
      } else {
        console.log(`[BatchBuilder] Active batch ${activeBatch._id} is ${activeBatch.status}; waiting for its next action.`);
      }
      return; // Preserve the single-active-batch rule.
    }

    const batchSize = ConfigManager.appConfig.batchSize || 10;

    // 2. Find a provider that has enough pending links
    const providerCounts = await Link.aggregate([
      { $match: { conversionStatus: "PENDING" } },
      { $group: { _id: "$providerId", count: { $sum: 1 } } },
      { $match: { count: { $gte: batchSize } } }
    ]);

    if (providerCounts.length === 0) {
      // console.log(`[BatchBuilder] 🔄 No provider has enough pending links (needs ${batchSize}).`);
      return;
    }

    const targetProviderId = providerCounts[0]._id;

    // 3. Query Oldest Pending Links (FIFO) for the matched provider
    const pendingLinks = await Link.find({ 
      conversionStatus: "PENDING",
      providerId: targetProviderId
    })
      .sort({ createdAt: 1 })
      .limit(batchSize);

    if (pendingLinks.length < batchSize) return; // Safety check

    const linkIds = pendingLinks.map((l) => l._id);

    // 4. Update Link States to Prevent Duplicate Batching
    await Link.updateMany(
      { _id: { $in: linkIds } },
      { $set: { conversionStatus: "BATCHED" } },
    );

    // 5. Create Conversion Batch Record
    const batch = await ConversionBatch.create({
      providerId: targetProviderId,
      status: "CREATED",
      linkIds: linkIds,
    });

    console.log(`[BatchBuilder] 📦 Created new conversion batch ${batch._id}`);

    // 6. Handoff to Sender
    await ConverterSender.sendBatch(batch, pendingLinks);
  }
}

module.exports = new BatchBuilder();
