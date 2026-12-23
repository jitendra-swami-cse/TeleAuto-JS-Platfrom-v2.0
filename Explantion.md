# **TeleAuto Platform — Deep Codebase & Architecture Analysis**

I have inspected the uploaded `Current State.zip`, including its JavaScript modules, MongoDB models, configuration files, background workers, debugging utility and documentation.

This is not simply a Telegram message-forwarding script. It is a **multi-account, database-driven Telegram automation platform** with several independent processing pipelines.

Its primary purpose is to:

1. Monitor selected Telegram source channels.
2. Extract URLs from incoming messages.
3. Identify supported link providers.
4. Store links and message information in MongoDB.
5. Download associated media.
6. Send collected URLs to converter bots in batches.
7. Receive converted URLs.
8. Route converted links to appropriate destination channels.
9. Enforce broadcasting limits.
10. Optionally delete published messages after a configured period.
11. Maintain logs, statistics and recovery information.

There are several architectural decisions worth understanding before making further changes.

# **1. Overall architecture**

The project follows a modular, worker-based architecture.

It has five major architectural layers:

- **Application layer:** CLI entry point and startup/shutdown orchestration.
- **Core infrastructure:** Configuration, Telegram clients, sessions, database, logging and rate-limit management.
- **Feature modules:** Monitoring, conversion, media downloading, broadcasting, history synchronization and diagnostics.
- **Data layer:** MongoDB models and persistent processing states.
- **Configuration layer:** JSON files defining accounts, source channels, destination channels and providers.

## **High-level architecture diagram**

\#chatgpt-mermaid-\_r_t7\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_t7\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_t7\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_t7\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_t7\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_t7\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_t7\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_t7\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_t7\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_t7\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_t7\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_t7\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_t7\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_t7\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_t7\_ p{margin:0;}#chatgpt-mermaid-\_r_t7\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_t7\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_t7\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_t7\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_t7\_ .label text,#chatgpt-mermaid-\_r_t7\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_t7\_ .node rect,#chatgpt-mermaid-\_r_t7\_ .node circle,#chatgpt-mermaid-\_r_t7\_ .node ellipse,#chatgpt-mermaid-\_r_t7\_ .node polygon,#chatgpt-mermaid-\_r_t7\_ .node path{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_t7\_ .rough-node .label text,#chatgpt-mermaid-\_r_t7\_ .node .label text,#chatgpt-mermaid-\_r_t7\_ .image-shape .label,#chatgpt-mermaid-\_r_t7\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_t7\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_t7\_ .rough-node .label,#chatgpt-mermaid-\_r_t7\_ .node .label,#chatgpt-mermaid-\_r_t7\_ .image-shape .label,#chatgpt-mermaid-\_r_t7\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_t7\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_t7\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_t7\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_t7\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_t7\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_t7\_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_t7\_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_t7\_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_t7\_ .labelBkg{background-color:rgba(0, 0, 0, 0.5);}#chatgpt-mermaid-\_r_t7\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_t7\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_t7\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_t7\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_t7\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_t7\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_t7\_ .icon-shape,#chatgpt-mermaid-\_r_t7\_ .image-shape{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_t7\_ .icon-shape p,#chatgpt-mermaid-\_r_t7\_ .image-shape p{background-color:rgb(0, 0, 0);padding:2px;}#chatgpt-mermaid-\_r_t7\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_t7\_ .image-shape .label rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_t7\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_t7\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_t7\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_t7\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_t7\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_t7\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_t7\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_t7\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_t7\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_t7\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_t7\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_t7\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_t7\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_t7\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_t7\_ .node rect,#chatgpt-mermaid-\_r_t7\_ .node circle,#chatgpt-mermaid-\_r_t7\_ .node ellipse,#chatgpt-mermaid-\_r_t7\_ .node polygon,#chatgpt-mermaid-\_r_t7\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_t7\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_t7\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_t7\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_t7\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_t7\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}CLI / src/index.jsCLI Startup OrchestratorConfigManagerDatabaseManagerClientManagerTelegram Accounts / GramJSListenerManager +EventRouterMonitoring ModuleHistory Sync ModuleMedia DownloaderConversion PipelineBroadcast PipelineDeletion WorkerMedia Cleanup WorkerSystem Summary WorkerMongoDBLocal Media StorageDestination Telegram ChannelsConverter Bots

**Important architectural characteristic:** Telegram event handling is separate from background processing.

When a source message arrives, the event handler records and prepares work. It does not perform the entire conversion and broadcasting pipeline synchronously.

Instead, background workers periodically inspect MongoDB for records requiring further processing.

This separation is one of the strongest aspects of the current architecture.

# **2. Project directory structure**

Here is the actual structure of the uploaded codebase, grouped by responsibility.

```
TeleAuto/
│
├── package.json
│
├── src/
│   │
│   ├── index.js
│   │
│   ├── cli/
│   │   └── index.js
│   │
│   ├── config/
│   │   ├── accounts.json
│   │   ├── config.json
│   │   ├── source-channels.json
│   │   ├── destination-channels.json
│   │   └── providers.json
│   │
│   ├── core/
│   │   ├── config/
│   │   │   └── ConfigManager.js
│   │   │
│   │   ├── database/
│   │   │   └── DatabaseManager.js
│   │   │
│   │   ├── events/
│   │   │   └── EventRouter.js
│   │   │
│   │   ├── logging/
│   │   │   └── Logger.js
│   │   │
│   │   └── telegram/
│   │       ├── ClientFactory.js
│   │       ├── ClientManager.js
│   │       ├── ListenerManager.js
│   │       ├── LoginWizard.js
│   │       ├── SessionManager.js
│   │       ├── TelegramErrorUtils.js
│   │       └── TelegramRateLimitManager.js
│   │
│   ├── models/
│   │   ├── Message.js
│   │   ├── Link.js
│   │   ├── ConversionBatch.js
│   │   ├── BroadcastTask.js
│   │   └── DeletionTask.js
│   │
│   └── modules/
│       ├── monitoring/
│       ├── history/
│       ├── media/
│       ├── conversion/
│       ├── broadcast/
│       └── diagnostics/
│
├── data/
│   └── media/
│
├── storage/
│   └── sessions/
│
├── logs/
│
├── docs/
│
└── scripts/
    └── debug-worker.js
```

## **What each directory is responsible for**

| Directory     | Responsibility                                                      |
| ------------- | ------------------------------------------------------------------- |
| `cli`         | Starts and coordinates the application                              |
| `config`      | Holds application settings and Telegram channel/account definitions |
| `core`        | Shared infrastructure and services                                  |
| `models`      | Defines MongoDB document structures                                 |
| `monitoring`  | Receives source messages and extracts links                         |
| `history`     | Retrieves historical Telegram messages                              |
| `media`       | Downloads and manages source media                                  |
| `conversion`  | Communicates with converter bots                                    |
| `broadcast`   | Creates, sends and deletes destination messages                     |
| `diagnostics` | Generates system summaries                                          |
| `scripts`     | Developer debugging utilities                                       |
| `docs`        | Operational and developer documentation                             |

One important distinction: `src/core` contains reusable infrastructure, while `src/modules` contains business functionality.

That is a sensible separation and should generally be preserved.

# **3. Application startup — exactly what happens**

The actual execution begins with:

```
npm start
```

According to `package.json`, this executes:

```
node src/index.js start
```

## **Startup sequence**

\#chatgpt-mermaid-\_r_ts\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_ts\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_ts\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_ts\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_ts\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_ts\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_ts\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_ts\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_ts\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_ts\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_ts\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_ts\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_ts\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_ts\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_ts\_ p{margin:0;}#chatgpt-mermaid-\_r_ts\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_ts\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_ts\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_ts\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_ts\_ .label text,#chatgpt-mermaid-\_r_ts\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_ts\_ .node rect,#chatgpt-mermaid-\_r_ts\_ .node circle,#chatgpt-mermaid-\_r_ts\_ .node ellipse,#chatgpt-mermaid-\_r_ts\_ .node polygon,#chatgpt-mermaid-\_r_ts\_ .node path{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_ts\_ .rough-node .label text,#chatgpt-mermaid-\_r_ts\_ .node .label text,#chatgpt-mermaid-\_r_ts\_ .image-shape .label,#chatgpt-mermaid-\_r_ts\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_ts\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_ts\_ .rough-node .label,#chatgpt-mermaid-\_r_ts\_ .node .label,#chatgpt-mermaid-\_r_ts\_ .image-shape .label,#chatgpt-mermaid-\_r_ts\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_ts\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_ts\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_ts\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_ts\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_ts\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_ts\_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_ts\_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_ts\_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_ts\_ .labelBkg{background-color:rgba(0, 0, 0, 0.5);}#chatgpt-mermaid-\_r_ts\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_ts\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_ts\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_ts\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_ts\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_ts\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_ts\_ .icon-shape,#chatgpt-mermaid-\_r_ts\_ .image-shape{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_ts\_ .icon-shape p,#chatgpt-mermaid-\_r_ts\_ .image-shape p{background-color:rgb(0, 0, 0);padding:2px;}#chatgpt-mermaid-\_r_ts\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_ts\_ .image-shape .label rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_ts\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_ts\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_ts\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_ts\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_ts\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_ts\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_ts\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ts\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_ts\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ts\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_ts\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_ts\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_ts\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_ts\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_ts\_ .node rect,#chatgpt-mermaid-\_r_ts\_ .node circle,#chatgpt-mermaid-\_r_ts\_ .node ellipse,#chatgpt-mermaid-\_r_ts\_ .node polygon,#chatgpt-mermaid-\_r_ts\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_ts\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_ts\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_ts\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_ts\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_ts\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}npm startsrc/index.jsCLI parses start commandLoad .envConfigManager.loadAll()Logger.initialize()Connect MongoDBDatabase connected?Exit applicationFind enabled accountsAccounts available?Connect Telegram accountsCheck Telegram authorizationAuthorized?Interactive loginRegister account clientAttach Telegram event listenersSynchronize historicalmessagesRecover/start mediadownloaderStart BatchBuilderStart BroadcastTaskCreatorStart BroadcastWorkerStart MediaCleanupWorkerStart DeletionWorkerStart SystemSummaryWorkerApplication runningNoYesNoYesNoYes

Let's examine the important stages.

### **Stage 1: Configuration loading**

File:

`src/core/config/ConfigManager.js`

The `loadAll()` method reads:

- `accounts.json`
- `config.json`
- `source-channels.json`
- `destination-channels.json`
- `providers.json`

It stores their contents in memory.

Other modules subsequently access this shared configuration through:

```
ConfigManager.appConfig
ConfigManager.accounts
ConfigManager.sourceChannels
ConfigManager.destinationChannels
ConfigManager.providers
```

The configuration is loaded once during startup. The current implementation does not automatically reload changed JSON files while running.

### **Stage 2: Database connection**

File:

`src/core/database/DatabaseManager.js`

MongoDB is mandatory.

The connection string comes from:

```
MONGODB_URI=...
```

If this environment variable is missing or MongoDB cannot connect, startup terminates.

### **Stage 3: Telegram account connections**

Files:

- `ClientFactory.js`
- `ClientManager.js`
- `SessionManager.js`
- `LoginWizard.js`

For every enabled account:

1. Load its StringSession.
2. Create a GramJS Telegram client.
3. Connect to Telegram.
4. Check authorization.
5. Perform interactive login if necessary.
6. Save the session after login.
7. Register the client in `ClientManager.clients`.

Clients are stored in a JavaScript `Map`:

```
this.clients = new Map();
```

Conceptually:

```
ClientManager
│
├── JitendraNath → Telegram Client 1
│
└── NimbaRam     → Telegram Client 2
```

Other modules obtain clients using:

```
ClientManager.getClient(accountId);
```

This centralizes Telegram connections rather than creating a new client inside every worker.

### **Stage 4: Attach event listeners**

File:

`src/core/telegram/ListenerManager.js`

Each connected client receives one top-level new-message listener.

```
client.addEventHandler(
    EventRouter.handleNewMessage(account._id),
    new NewMessage({})
);
```

The empty filter means the listener receives all new messages accessible to that account.

The EventRouter subsequently decides whether a message is relevant.

### **Stage 5: Historical synchronization**

File:

`src/modules/history/HistorySyncModule.js`

This happens before the regular background workers start.

The system checks historical messages for configured source channels and sends qualifying messages through the same `MonitoringModule` used by live monitoring.

### **Stage 6: Background workers start**

The CLI starts the following workers:

| Worker               | Purpose                                |
| -------------------- | -------------------------------------- |
| MediaDownloader      | Downloads pending source media         |
| BatchBuilder         | Creates conversion batches             |
| BroadcastTaskCreator | Creates destination broadcast tasks    |
| BroadcastWorker      | Sends messages to destination channels |
| MediaCleanupWorker   | Deletes eligible old media files       |
| DeletionWorker       | Deletes published Telegram messages    |
| SystemSummaryWorker  | Generates system reports               |

These workers are long-running processes controlled by timers.

**Important:** The application does not need to receive a new Telegram message to continue processing previously collected links. Once records exist in MongoDB, the relevant workers can continue processing them independently.

# **4. Telegram message monitoring — the first processing pipeline**

This is where new information enters the system.

Relevant files:

```
src/core/telegram/
    ListenerManager.js
    EventRouter.js

src/modules/monitoring/
    MonitoringModule.js
    SourceChannelFilter.js
    LinkExtractor.js
    URLNormalizer.js
```

## **4.1 Event routing**

The flow is:

```
Telegram New Message
        |
        v
ListenerManager
        |
        v
EventRouter
        |
        v
SourceChannelFilter
        |
        +----------------------+
        |                      |
    Source Channel         Private Message
        |                      |
        v                      v
MonitoringModule        ConverterListener
```

The `EventRouter` performs two relevant checks:

**Route A — Source channel message**

```
const sourceChannel = SourceChannelFilter.isSourceChannel(message);

if (sourceChannel) {
    await MonitoringModule.processMessage(
        message,
        accountId,
        sourceChannel
    );
    return;
}
```

**Route B — Private message**

```
if (message.isPrivate && ConfigManager.appConfig.converters) {
    await ConverterListener.processMessage(message, accountId);
}
```

This second route is important because converter bots respond through private Telegram conversations.

## **4.2 Source channel identification**

`SourceChannelFilter.js` compares the incoming Telegram peer ID against the IDs in `source-channels.json`.

It supports:

- Telegram channel IDs.
- Telegram group IDs.
- Telegram user IDs.

For a channel, GramJS may expose the raw channel ID without the `-100` prefix.

The filter accommodates this by comparing both representations.

For example:

```
Configured ID: -1003913577855
Incoming ID:    3913577855
```

The filter recognizes them as the same channel.

If no configured channel matches, the message does not enter the monitoring pipeline.

## **4.3 Link extraction**

File:

`src/modules/monitoring/LinkExtractor.js`

The system extracts HTTP and HTTPS URLs using:

```
const urlRegex = /(https?:\/\/[^\s]+)/g;
```

It also removes exact duplicate URLs within the same message.

Example:

**Incoming Telegram message:**

```
Video 1:
https://terabox.com/s/ABC123

Video 2:
https://terabox.com/s/XYZ456

Video 1 again:
https://terabox.com/s/ABC123
```

**Extracted result:**

```
[
    "https://terabox.com/s/ABC123",
    "https://terabox.com/s/XYZ456"
]
```

There are two unique URLs.

If no URL is found, processing stops.

An important consequence: messages without URLs are not stored in the `Message` collection by the current MonitoringModule.

## **4.4 Message storage**

File:

`src/modules/monitoring/MonitoringModule.js`

The system creates a `Message` document containing:

- Telegram message ID.
- Source channel ID.
- Original message text.
- Extracted URLs.
- Media identifier.
- Received timestamp.

The corresponding MongoDB model is:

`src/models/Message.js`

It uses a capped MongoDB collection with a default maximum of 1,000 documents and an approximate 50 MB size limit.

This is a limited message cache, not the permanent source of truth for all processing.

## **4.5 Provider identification**

The system does not convert every URL.

It checks the configured converter definitions in `config.json`.

Your current configuration contains two converter definitions:

| Provider | Matching keywords  | Converter bot            |
| -------- | ------------------ | ------------------------ |
| TeraBox  | `tera`, `1024tera` | `LinkConvertTeraAbot`    |
| Diskwala | `diskwala`         | `DW2DW_LinkConverterBot` |

For example:

```
https://terabox.com/s/ABC123
```

Matches the TeraBox keywords.

A URL that does not match any configured provider is ignored by the conversion pipeline.

## **4.6 URL normalization and duplicate prevention**

File:

`src/modules/monitoring/URLNormalizer.js`

This module creates a canonical URL representation.

It removes:

- Protocol (`http` or `https`).
- Query parameters.
- URL fragments.
- Trailing slashes.

It also maps configured domain aliases to canonical providers.

Example:

```
https://www.terabox.com/s/ABC123?from=share
```

Becomes:

```
terabox.com/s/ABC123
```

The normalized URL is stored in the `Link` collection.

The `Link` schema declares:

```
normalizedUrl: {
    type: String,
    required: true,
    unique: true
}
```

This provides global duplicate prevention.

If the same normalized link arrives again from another source channel, MongoDB rejects the duplicate.

**One important limitation:** This is global deduplication, not per-source-message deduplication. Different original URLs that normalize to the same hostname and path will also be treated as duplicates.

# **5. The Link model — the central processing record**

The most important database model in this project is:

`src/models/Link.js`

Almost every major worker interacts with it.

A Link document represents one extracted URL and its associated processing information.

Its fields can be understood in five groups.

| Group        | Important fields                                             | Purpose                      |
| ------------ | ------------------------------------------------------------ | ---------------------------- |
| Source       | `sourceChannelId`, `sourceChannelTitle`, `telegramMessageId` | Identifies origin            |
| URL          | `originalUrl`, `normalizedUrl`, `convertedUrl`, `providerId` | Tracks URL conversion        |
| Media        | `mediaId`, `mediaStatus`, download timestamps and attempts   | Tracks downloaded attachment |
| Conversion   | `conversionStatus`, `conversionBatchId`                      | Tracks converter pipeline    |
| Broadcasting | `broadcastStatus`, destination tracking arrays               | Tracks publication           |

## **5.1 The three independent processing states**

A particularly important design decision is that the system maintains separate states for:

1. Media downloading.
2. URL conversion.
3. Broadcasting.

They are not one combined status.

For example, one Link document could contain:

```
mediaStatus       = COMPLETED
conversionStatus  = COMPLETED
broadcastStatus   = TASKS_CREATED
```

This means:

- Media is downloaded.
- URL conversion is complete.
- Broadcasting tasks have been created.
- Publication may still be pending.

## **5.2 State transitions**

\#chatgpt-mermaid-\_r_10o\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_10o\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_10o\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_10o\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_10o\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_10o\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_10o\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_10o\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_10o\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_10o\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_10o\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_10o\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_10o\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_10o\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_10o\_ p{margin:0;}#chatgpt-mermaid-\_r_10o\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_10o\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_10o\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_10o\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_10o\_ .label text,#chatgpt-mermaid-\_r_10o\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_10o\_ .node rect,#chatgpt-mermaid-\_r_10o\_ .node circle,#chatgpt-mermaid-\_r_10o\_ .node ellipse,#chatgpt-mermaid-\_r_10o\_ .node polygon,#chatgpt-mermaid-\_r_10o\_ .node path{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_10o\_ .rough-node .label text,#chatgpt-mermaid-\_r_10o\_ .node .label text,#chatgpt-mermaid-\_r_10o\_ .image-shape .label,#chatgpt-mermaid-\_r_10o\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_10o\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_10o\_ .rough-node .label,#chatgpt-mermaid-\_r_10o\_ .node .label,#chatgpt-mermaid-\_r_10o\_ .image-shape .label,#chatgpt-mermaid-\_r_10o\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_10o\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_10o\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_10o\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_10o\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_10o\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_10o\_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_10o\_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_10o\_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_10o\_ .labelBkg{background-color:rgba(0, 0, 0, 0.5);}#chatgpt-mermaid-\_r_10o\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_10o\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_10o\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_10o\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_10o\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_10o\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_10o\_ .icon-shape,#chatgpt-mermaid-\_r_10o\_ .image-shape{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_10o\_ .icon-shape p,#chatgpt-mermaid-\_r_10o\_ .image-shape p{background-color:rgb(0, 0, 0);padding:2px;}#chatgpt-mermaid-\_r_10o\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_10o\_ .image-shape .label rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_10o\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_10o\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_10o\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_10o\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_10o\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_10o\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_10o\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_10o\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_10o\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_10o\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_10o\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_10o\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_10o\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_10o\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_10o\_ .node rect,#chatgpt-mermaid-\_r_10o\_ .node circle,#chatgpt-mermaid-\_r_10o\_ .node ellipse,#chatgpt-mermaid-\_r_10o\_ .node polygon,#chatgpt-mermaid-\_r_10o\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_10o\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_10o\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_10o\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_10o\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_10o\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}New Link CreatedMedia ProcessingConversion ProcessingPENDINGPROCESSINGCOMPLETEDFAILEDPENDINGBATCHEDBATCH_SENTCOMPLETEDFAILEDBroadcast ProcessingNOT_CREATEDTASKS_CREATEDBROADCASTINGCOMPLETEDFAILED

There is one qualification: the diagram shows the conceptual pipeline, not every literal database transition.

For example, the current code does not consistently update `broadcastStatus` to `BROADCASTING`, and the conversion failure values used by some modules do not match the Link schema enum.

I will explain these discrepancies in the audit section.

# **6. Media downloading pipeline**

Relevant files:

```
src/modules/media/
    MediaDownloader.js
    MediaCleanupWorker.js
```

This is one of the more sophisticated parts of the current codebase.

Unlike a basic download script, it implements:

- A persistent download queue.
- Configurable concurrency.
- Processing locks.
- Retry scheduling.
- FloodWait handling.
- Recovery of interrupted downloads.
- Grouping of media associated with the same Telegram message.
- Graceful shutdown support.

## **6.1 When does downloading begin?**

Suppose a monitored Telegram message contains:

- Two URLs.
- One attached video.

MonitoringModule creates two Link records.

Both initially receive:

```
mediaId     = pending
mediaStatus = PENDING
```

After saving the records, MonitoringModule calls:

```
await ClientManager.startMediaDownloader();
```

The downloader checks MongoDB for pending media records.

If there are pending records, it starts its polling process.

If there are none, it remains stopped.

This is a demand-driven worker rather than a permanently running media polling process.

## **6.2 Download scheduling**

The downloader checks:

```
mediaDownloadConcurrency
```

Your current configuration sets:

```
"mediaDownloadConcurrency": 1
```

Therefore, only one message-media group can be downloaded at a time.

Its default polling interval is five seconds.

The scheduler:

1. Finds pending Link records.
2. Orders them by creation time.
3. Checks whether the relevant Telegram account is in a FloodWait cooldown.
4. Claims a pending record atomically.
5. Marks sibling Link records from the same Telegram message as processing.
6. Starts the actual download.

The atomic claim is important:

```
Link.findOneAndUpdate(
    {
        _id: candidate._id,
        mediaStatus: 'PENDING'
    },
    {
        $set: {
            mediaStatus: 'PROCESSING'
        }
    },
    { new: true }
);
```

It reduces the risk of two workers claiming the same database record.

## **6.3 Why media is grouped by Telegram message**

Suppose one Telegram message contains:

```
URL A
URL B
URL C
```

and one video attachment.

The system creates three Link records, but downloading the video three times would be wasteful.

Instead, it groups records using:

```
sourceChannelId + telegramMessageId
```

Only one download is performed.

The resulting media identifier is assigned to all associated Link records.

Conceptually:

\#chatgpt-mermaid-\_r_124\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_124\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_124\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_124\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_124\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_124\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_124\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_124\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_124\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_124\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_124\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_124\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_124\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_124\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_124\_ p{margin:0;}#chatgpt-mermaid-\_r_124\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_124\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_124\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_124\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_124\_ .label text,#chatgpt-mermaid-\_r_124\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_124\_ .node rect,#chatgpt-mermaid-\_r_124\_ .node circle,#chatgpt-mermaid-\_r_124\_ .node ellipse,#chatgpt-mermaid-\_r_124\_ .node polygon,#chatgpt-mermaid-\_r_124\_ .node path{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_124\_ .rough-node .label text,#chatgpt-mermaid-\_r_124\_ .node .label text,#chatgpt-mermaid-\_r_124\_ .image-shape .label,#chatgpt-mermaid-\_r_124\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_124\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_124\_ .rough-node .label,#chatgpt-mermaid-\_r_124\_ .node .label,#chatgpt-mermaid-\_r_124\_ .image-shape .label,#chatgpt-mermaid-\_r_124\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_124\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_124\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_124\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_124\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_124\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_124\_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_124\_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_124\_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_124\_ .labelBkg{background-color:rgba(0, 0, 0, 0.5);}#chatgpt-mermaid-\_r_124\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_124\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_124\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_124\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_124\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_124\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_124\_ .icon-shape,#chatgpt-mermaid-\_r_124\_ .image-shape{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_124\_ .icon-shape p,#chatgpt-mermaid-\_r_124\_ .image-shape p{background-color:rgb(0, 0, 0);padding:2px;}#chatgpt-mermaid-\_r_124\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_124\_ .image-shape .label rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_124\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_124\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_124\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_124\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_124\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_124\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_124\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_124\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_124\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_124\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_124\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_124\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_124\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_124\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_124\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_124\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_124\_ .node rect,#chatgpt-mermaid-\_r_124\_ .node circle,#chatgpt-mermaid-\_r_124\_ .node ellipse,#chatgpt-mermaid-\_r_124\_ .node polygon,#chatgpt-mermaid-\_r_124\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_124\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_124\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_124\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_124\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_124\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Telegram Message #500Link ALink BLink CSame Media GroupOne Telegram DownloadOne Local Media FileUpdate Link AUpdate Link BUpdate Link C

This is a good optimization.

## **6.4 Local file naming**

The downloader generates a media identifier using:

- UTC message date and time.
- Source channel ID.
- Telegram message ID.
- A sequence suffix.

For example, the pattern is:

```
YYYYMMDD-HHMMSS-CHANNELID-MESSAGEID-001.mp4
```

This reduces the possibility of different channels overwriting each other's files.

Media is stored under:

```
data/media/
```

The actual extension is determined from Telegram media metadata.

Supported extensions include MP4, MKV, WebM, MOV, AVI, JPEG, PNG, GIF, WebP, MP3, OGG and PDF.

## **6.5 Retry and recovery mechanism**

Your current configuration:

| Setting            | Value                                   |
| ------------------ | --------------------------------------- |
| Concurrency        | 1                                       |
| Poll interval      | 5 seconds                               |
| Maximum attempts   | 2                                       |
| Processing timeout | 900 seconds                             |
| Normal retry delay | 15 seconds multiplied by attempt number |

If a download fails:

```
PROCESSING
    |
    v
Download error
    |
    v
Attempts remaining?
    |
    +---- YES ----> PENDING
    |
    +---- NO -----> FAILED
```

If Telegram returns FloodWait, the retry is scheduled according to Telegram's requested waiting period.

The system also handles interrupted downloads.

For example:

- Application starts downloading a video.
- Application crashes.
- The Link record remains `PROCESSING`.
- The application restarts.
- The downloader initialization detects the interrupted record.
- It requeues the download if attempts remain.

This recovery logic is particularly useful for long-running automation.

## **6.6 What happens after downloading?**

The Link record becomes:

```
mediaStatus = COMPLETED
mediaId     = generated media identifier
```

The BroadcastWorker can now retrieve the corresponding local file.

There is an important architectural separation here:

**The media downloader does not publish Telegram messages. It only prepares local media for the broadcasting pipeline.**

# **7. URL conversion pipeline**

Relevant files:

```
src/modules/conversion/
    BatchBuilder.js
    ConverterSender.js
    ConverterListener.js

src/models/
    ConversionBatch.js
```

This pipeline communicates with external Telegram converter bots.

It uses a batch-processing approach rather than sending every URL individually.

## **7.1 Batch creation**

`BatchBuilder.js` periodically checks MongoDB.

Your configuration specifies:

```
"batchSize": 10
```

The builder searches for providers with at least ten pending links.

For example:

```
TeraBox:
    15 pending links

Diskwala:
    23 pending links
```

It selects one eligible provider and retrieves its oldest ten links.

The selected links become:

```
conversionStatus = BATCHED
```

A new ConversionBatch document is created:

```
status = CREATED
providerId = selected provider
linkIds = [10 Link IDs]
```

Only one active batch is permitted globally.

The active states are:

```
CREATED
SENT
```

This is a deliberate single-active-batch mechanism.

## **7.2 Sending the batch**

`ConverterSender.js` identifies the appropriate converter bot using `providerId`.

It then selects the configured Telegram account.

The batch message contains entries in this format:

```
1. - MONGODB_LINK_ID - ORIGINAL_URL |
2. - MONGODB_LINK_ID - ORIGINAL_URL |
3. - MONGODB_LINK_ID - ORIGINAL_URL |
```

The converter bot receives the complete batch in one message.

After successful transmission:

```
ConversionBatch.status = SENT
```

And the associated Links become:

```
conversionStatus = BATCH_SENT
```

The system records the request Telegram message ID and converter account ID.

## **7.3 Receiving converter responses**

This is where `ConverterListener.js` becomes important.

The EventRouter receives private messages and passes them to ConverterListener.

The listener:

1. Retrieves the sender.
2. Checks the sender username against configured converter bots.
3. Finds an active batch associated with the responding Telegram account.
4. Reads the bot's response.
5. Extracts MongoDB ObjectIds.
6. Extracts converted HTTP/HTTPS URLs.
7. Updates corresponding Link records.
8. Updates the ConversionBatch status.

Expected successful result:

```
Original URL:
https://terabox.com/s/ABC123

Converted URL:
https://example.com/download/ABC123
```

The Link becomes:

```
convertedUrl     = converted URL
conversionStatus = COMPLETED
```

If the returned URL is missing or unchanged, the Link is marked `FAILED_TO_PARSE`.

## **7.4 Conversion pipeline diagram**

\#chatgpt-mermaid-\_r_148\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_148\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_148\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_148\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_148\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_148\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_148\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_148\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_148\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_148\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_148\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_148\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_148\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_148\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_148\_ p{margin:0;}#chatgpt-mermaid-\_r_148\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_148\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_148\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_148\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_148\_ .label text,#chatgpt-mermaid-\_r_148\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_148\_ .node rect,#chatgpt-mermaid-\_r_148\_ .node circle,#chatgpt-mermaid-\_r_148\_ .node ellipse,#chatgpt-mermaid-\_r_148\_ .node polygon,#chatgpt-mermaid-\_r_148\_ .node path{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_148\_ .rough-node .label text,#chatgpt-mermaid-\_r_148\_ .node .label text,#chatgpt-mermaid-\_r_148\_ .image-shape .label,#chatgpt-mermaid-\_r_148\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_148\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_148\_ .rough-node .label,#chatgpt-mermaid-\_r_148\_ .node .label,#chatgpt-mermaid-\_r_148\_ .image-shape .label,#chatgpt-mermaid-\_r_148\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_148\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_148\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_148\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_148\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_148\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_148\_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_148\_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_148\_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_148\_ .labelBkg{background-color:rgba(0, 0, 0, 0.5);}#chatgpt-mermaid-\_r_148\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_148\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_148\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_148\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_148\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_148\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_148\_ .icon-shape,#chatgpt-mermaid-\_r_148\_ .image-shape{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_148\_ .icon-shape p,#chatgpt-mermaid-\_r_148\_ .image-shape p{background-color:rgb(0, 0, 0);padding:2px;}#chatgpt-mermaid-\_r_148\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_148\_ .image-shape .label rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_148\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_148\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_148\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_148\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_148\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_148\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_148\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_148\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_148\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_148\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_148\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_148\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_148\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_148\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_148\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_148\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_148\_ .node rect,#chatgpt-mermaid-\_r_148\_ .node circle,#chatgpt-mermaid-\_r_148\_ .node ellipse,#chatgpt-mermaid-\_r_148\_ .node polygon,#chatgpt-mermaid-\_r_148\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_148\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_148\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_148\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_148\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_148\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Links in MongoDBBatchBuilderEnough links for provider?Select oldest linksMark links BATCHEDCreate ConversionBatchConverterSenderSend URLs to Converter BotBatch status SENTConverter Bot processes URLsBot response receivedConverterListenerExtract IDs and converted URLsUpdate Link recordsBatch COMPLETEDLinks available forbroadcastingNoYes

**Important:** The current conversion pipeline has a response-matching issue that needs attention. I will cover it in section 12 because it can affect whether converted links actually reach broadcasting.

# **8. Broadcasting pipeline**

Relevant files:

```
src/modules/broadcast/
    BroadcastRulesChecker.js
    BroadcastTaskCreator.js
    BroadcastWorker.js
```

This pipeline takes successfully converted URLs and publishes them to configured destination channels.

It is separated into two distinct operations:

1. Creating broadcast tasks.
2. Executing broadcast tasks.

That separation is useful because task creation does not require immediate Telegram transmission.

## **8.1 BroadcastTaskCreator**

The worker looks for:

```
{
    conversionStatus: 'COMPLETED',
    broadcastStatus: 'NOT_CREATED'
}
```

It processes up to 50 Links in each execution.

For each Link, it determines the eligible destination channels.

There are two important routing rules.

**Rule A — Source-to-destination mapping**

Your `source-channels.json` contains:

```
"broadcastTo": [
    "-1005756102638",
    "-1005677697420"
]
```

This allows a source channel to specify which destinations should receive its links.

**Rule B — Destination provider restrictions**

Your destination configuration includes:

```
"allowedProviders": ["diskwala"]
```

This means a destination configured this way only accepts links belonging to the Diskwala provider.

Both rules are applied before tasks are created.

## **8.2 Account assignment**

Each destination can specify:

```
"ownerAccountId": "NimbaRam"
```

The task is assigned to that account.

If the destination does not specify an owner account, the code falls back to the first enabled account with `broadcastingEnabled: true`.

The resulting task contains:

```
linkId
destinationChannelId
broadcasterAccountId
status = QUEUED
```

One Link may generate multiple BroadcastTask documents.

For example:

```
One converted Link
       |
       +---- Destination A → Task A
       |
       +---- Destination B → Task B
```

This allows independent tracking of publication to different channels.

## **8.3 BroadcastWorker**

The BroadcastWorker periodically queries:

```
{
    status: 'QUEUED',
    scheduledAt: {
        $lte: new Date()
    }
}
```

It retrieves up to ten tasks per execution.

For each task:

1. Mark task `PROCESSING`.
2. Retrieve the corresponding Link.
3. Retrieve the assigned Telegram client.
4. Check account FloodWait cooldown.
5. Check configured broadcast limits.
6. Determine whether media is available.
7. Send media or text.
8. Record the resulting Telegram message ID.
9. Mark the task completed.
10. Schedule deletion if configured.
11. Update Link tracking information.

## **8.4 Media versus text broadcasting**

The system makes decisions based on `mediaStatus`.

| Media status   | Broadcasting behaviour                       |
| -------------- | -------------------------------------------- |
| `NOT_REQUIRED` | Send text only                               |
| `PENDING`      | Wait for downloader to start                 |
| `PROCESSING`   | Wait until media finishes or timeout expires |
| `COMPLETED`    | Send downloaded media with caption           |
| `FAILED`       | Send text only                               |

Your configuration:

```
"broadcastMediaWaitTimeoutSeconds": 240
```

The timeout is anchored to the time the media download actually starts.

If downloading takes longer than the allowed waiting period, the task sends text only.

The media download is not cancelled; it can still finish for other tasks.

## **8.5 Message content**

Currently, the message content is hardcoded inside `BroadcastWorker.js`:

```
const messageText =
    `${urlToSend}\n\nHow to watch video @how_to_watch\nPlease Join our Backup Channel @kaliya`;
```

Consequently, the destination message is not simply the converted URL.

It always includes the additional promotional text defined in the source code.

This is a code-level behaviour, not a setting in the JSON configuration.

## **8.6 Broadcasting architecture**

\#chatgpt-mermaid-\_r_15u\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_15u\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_15u\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_15u\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_15u\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_15u\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_15u\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_15u\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_15u\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_15u\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_15u\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_15u\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_15u\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_15u\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_15u\_ p{margin:0;}#chatgpt-mermaid-\_r_15u\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_15u\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_15u\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_15u\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_15u\_ .label text,#chatgpt-mermaid-\_r_15u\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_15u\_ .node rect,#chatgpt-mermaid-\_r_15u\_ .node circle,#chatgpt-mermaid-\_r_15u\_ .node ellipse,#chatgpt-mermaid-\_r_15u\_ .node polygon,#chatgpt-mermaid-\_r_15u\_ .node path{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_15u\_ .rough-node .label text,#chatgpt-mermaid-\_r_15u\_ .node .label text,#chatgpt-mermaid-\_r_15u\_ .image-shape .label,#chatgpt-mermaid-\_r_15u\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_15u\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_15u\_ .rough-node .label,#chatgpt-mermaid-\_r_15u\_ .node .label,#chatgpt-mermaid-\_r_15u\_ .image-shape .label,#chatgpt-mermaid-\_r_15u\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_15u\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_15u\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_15u\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_15u\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_15u\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_15u\_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_15u\_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_15u\_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_15u\_ .labelBkg{background-color:rgba(0, 0, 0, 0.5);}#chatgpt-mermaid-\_r_15u\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_15u\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_15u\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_15u\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_15u\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_15u\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_15u\_ .icon-shape,#chatgpt-mermaid-\_r_15u\_ .image-shape{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_15u\_ .icon-shape p,#chatgpt-mermaid-\_r_15u\_ .image-shape p{background-color:rgb(0, 0, 0);padding:2px;}#chatgpt-mermaid-\_r_15u\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_15u\_ .image-shape .label rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_15u\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_15u\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_15u\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_15u\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_15u\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_15u\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_15u\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_15u\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_15u\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_15u\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_15u\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_15u\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_15u\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_15u\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_15u\_ .node rect,#chatgpt-mermaid-\_r_15u\_ .node circle,#chatgpt-mermaid-\_r_15u\_ .node ellipse,#chatgpt-mermaid-\_r_15u\_ .node polygon,#chatgpt-mermaid-\_r_15u\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_15u\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_15u\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_15u\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_15u\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_15u\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Converted LinkBroadcastTaskCreatorFind eligible destinationsApply source routingApply provider restrictionsCreate BroadcastTaskdocumentsQUEUEDBroadcastWorkerCheck account cooldownCheck broadcast limitsMedia available?Send Media + CaptionSend TextReschedule TaskCOMPLETEDUpdate LinkCreate DeletionTask if enabledYesNo / failed / timeoutStill pending

# **9. Broadcasting limits and Telegram FloodWait management**

There are two different protection mechanisms.

They should not be confused.

## **9.1 Application-defined broadcast limits**

File:

`src/modules/broadcast/BroadcastRulesChecker.js`

The system supports three independent scopes:

| Scope       | Configuration location      |
| ----------- | --------------------------- |
| Global      | `config.json`               |
| Account     | `accounts.json`             |
| Destination | `destination-channels.json` |

Each scope can define:

```
{
    "maxPerHour": 20,
    "maxPerDay": 60,
    "minGapMinutes": 3
}
```

The worker checks:

- Successful messages in the previous rolling hour.
- Successful messages in the previous rolling 24 hours.
- Time since the latest successful broadcast.

Only successfully completed BroadcastTask records consume quota.

If a limit is reached, the task returns to `QUEUED` and receives a future `scheduledAt`.

This is a rolling-window system rather than a fixed clock-based hourly/daily reset.

## **9.2 Telegram FloodWait management**

Files:

```
TelegramErrorUtils.js
TelegramRateLimitManager.js
```

Telegram can independently tell the application to wait before making further requests.

The project:

1. Extracts the waiting period from the Telegram error.
2. Stores an account-level cooldown in memory.
3. Defers tasks using that account.
4. Allows other accounts to continue working.

For example:

```
NimbaRam:
    FloodWait = 120 seconds

JitendraNath:
    No cooldown
```

The cooldown for NimbaRam does not automatically block JitendraNath.

This is a useful multi-account coordination mechanism.

However, the cooldown is in-memory and is not persisted across application restarts.

# **10. Automatic deletion and media cleanup**

These are two completely separate cleanup operations.

## **10.1 Telegram message deletion**

File:

`src/modules/broadcast/DeletionWorker.js`

When a destination channel has:

```
"autoDeletionAfterHours": 24
```

and a broadcast succeeds, BroadcastWorker creates a DeletionTask.

Its information includes:

- Link ID.
- BroadcastTask ID.
- Destination channel ID.
- Telegram message ID.
- Account responsible for broadcasting.
- Scheduled deletion time.

The deletion worker periodically checks for:

```
{
    status: "PENDING",
    deleteAfter: {
        $lte: new Date()
    }
}
```

When the scheduled time arrives, it calls:

```
client.deleteMessages(
    task.destinationChannelId,
    [task.messageIdToDelete],
    { revoke: true }
);
```

The task becomes `COMPLETED` if successful.

## **10.2 Local media cleanup**

File:

`src/modules/media/MediaCleanupWorker.js`

This worker manages downloaded files on your local disk.

Current hardcoded thresholds:

| Threshold       | Maximum   |
| --------------- | --------- |
| Number of files | 1,000     |
| Total storage   | 1 GB      |
| Check interval  | 5 minutes |

It only considers media belonging to Links satisfying:

```
{
    broadcastStatus: "COMPLETED",
    mediaStatus: "COMPLETED"
}
```

It sorts eligible files by filename and removes the oldest ones until both storage thresholds are satisfied.

This protects media associated with links whose broadcasting pipeline has not finished.

One detail worth noting: `broadcastStatus: COMPLETED` means all associated broadcast tasks have reached terminal states, including failed tasks. It does not necessarily mean every destination successfully received the message.

# **11. MongoDB architecture and data relationships**

The project has five principal MongoDB models.

Understanding their relationships is essential when debugging or adding functionality.

\#chatgpt-mermaid-\_r_170\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_170\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_170\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_170\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_170\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_170\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_170\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_170\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_170\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_170\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_170\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_170\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_170\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_170\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_170\_ p{margin:0;}#chatgpt-mermaid-\_r_170\_ .entityBox{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_170\_ .relationshipLabelBox{fill:rgb(48, 48, 48);opacity:0.7;background-color:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_170\_ .relationshipLabelBox rect{opacity:0.5;}#chatgpt-mermaid-\_r_170\_ .labelBkg{background-color:rgba(48, 48, 48, 0.5);}#chatgpt-mermaid-\_r_170\_ .edgeLabel{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_170\_ .edgeLabel .label rect{fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_170\_ .edgeLabel .label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_170\_ .edgeLabel .label{fill:rgb(31, 78, 148);font-size:14px;}#chatgpt-mermaid-\_r_170\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_170\_ .edge-pattern-dashed{stroke-dasharray:8,8;}#chatgpt-mermaid-\_r_170\_ .node rect,#chatgpt-mermaid-\_r_170\_ .node circle,#chatgpt-mermaid-\_r_170\_ .node ellipse,#chatgpt-mermaid-\_r_170\_ .node polygon{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_170\_ .relationshipLine{stroke:rgb(175, 175, 175);stroke-width:1px;fill:none;}#chatgpt-mermaid-\_r_170\_ .marker{fill:none!important;stroke:rgb(175, 175, 175)!important;stroke-width:1;}#chatgpt-mermaid-\_r_170\_ [data-look=neo].labelBkg{background-color:rgba(48, 48, 48, 0.5);}#chatgpt-mermaid-\_r_170\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_170\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_170\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_170\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_170\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_170\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_170\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_170\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_170\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_170\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}MESSAGEObjectId_idnumbertelegramMessageIdstringsourceChannelIdstringmessageBodystring[]extractedLinksdatereceivedAtLINKObjectId_idstringoriginalUrlstringnormalizedUrlstringconvertedUrlstringproviderIdstringmediaStatusstringconversionStatusstringbroadcastStatusBROADCASTTASKObjectId_idObjectIdlinkIdstringdestinationChannelIdstringbroadcasterAccountIdstringstatusnumbertelegramMessageIdDELETIONTASKObjectId_idObjectIdlinkIdObjectIdbroadcastTaskIdstringdestinationChannelIdnumbermessageIdToDeletedatedeleteAfterstringstatusCONVERSIONBATCHObjectId_idstringproviderIdstringstatusObjectId[]linkIdsnumberrequestMessageIdnumberproviderResponseMessageIddatesentAtmessage reference by IDscreatescreatesbelongs to

A technical clarification: Message does not have a declared Mongoose relationship to Link. They are associated through their Telegram message and source-channel identifiers.

The other relationships use ObjectId references.

## **Example of one complete database journey**

Imagine the following incoming message:

```
Source Channel: Jannat 3
Telegram Message ID: 500

https://diskwala.com/ABC123
```

The system may create:

**Message collection**

```
Message:
    sourceChannelId = -1003913577855
    telegramMessageId = 500
    extractedLinks = [original URL]
```

**Link collection**

```
Link:
    originalUrl = original URL
    providerId = diskwala
    conversionStatus = PENDING
    mediaStatus = PENDING
    broadcastStatus = NOT_CREATED
```

**ConversionBatch collection**

```
ConversionBatch:
    providerId = diskwala
    status = SENT
    linkIds = [Link ObjectId]
```

After conversion:

```
Link:
    convertedUrl = converted URL
    conversionStatus = COMPLETED
```

**BroadcastTask collection**

```
BroadcastTask:
    linkId = Link ObjectId
    destinationChannelId = destination ID
    broadcasterAccountId = NimbaRam
    status = QUEUED
```

After broadcasting:

```
BroadcastTask:
    status = COMPLETED
    telegramMessageId = destination message ID
```

**DeletionTask collection**

```
DeletionTask:
    messageIdToDelete = destination message ID
    status = PENDING
    deleteAfter = scheduled date
```

This database-driven design makes it possible to inspect the lifecycle of individual links rather than relying exclusively on console output.

# **12. Important findings — issues and architectural weaknesses**

This section is particularly important. I found several things that deserve attention before extending the project.

I am separating actual code defects from design limitations and improvement opportunities.

## **12.1 Critical: Converter response matching uses ObjectId/string comparison**

File:

`src/modules/conversion/ConverterListener.js`

The current code checks:

```
if (!activeBatch.linkIds.includes(linkId)) {
    continue;
}
```

Here:

- `activeBatch.linkIds` contains MongoDB ObjectId objects.
- `linkId` extracted from the bot response is a JavaScript string.

These are different types.

JavaScript's `includes()` performs strict equality, so an ObjectId object does not equal its corresponding string.

**Potential consequence:** Valid converter responses can be ignored.

Even more importantly, the code subsequently marks the batch `COMPLETED` regardless of whether all expected Link records were successfully processed.

This can leave Links stuck in:

```
conversionStatus = BATCH_SENT
```

while their ConversionBatch is already `COMPLETED`.

Recommended correction:

```
const belongsToBatch = activeBatch.linkIds.some(
    id => id.toString() === linkId
);

if (!belongsToBatch) {
    continue;
}
```

The batch completion logic should also verify that every expected Link has reached a terminal conversion state.

High priority

&#x20;This is the first issue I would fix.

## **12.2 Critical: Link schema enum does not match conversion failure states**

File:

`src/models/Link.js`

Current enum:

```
conversionStatus: {
    type: String,
    enum: [
        'PENDING',
        'BATCHED',
        'BATCH_SENT',
        'COMPLETED',
        'FAILED'
    ]
}
```

However, other modules write:

```
FAILED_TO_PARSE
FAILED_TO_SEND
```

These values are not in the declared enum.

Some of the updates use `updateMany()` without `runValidators: true`, meaning MongoDB can still receive values that violate the declared Mongoose enum.

This creates inconsistent state definitions.

**Recommended approach:** Decide on one consistent failure-state vocabulary and use it throughout the schema and workers.

For example:

```
PENDING
BATCHED
BATCH_SENT
COMPLETED
FAILED_TO_SEND
FAILED_TO_PARSE
```

Alternatively, use a single `FAILED` state with a separate failure reason.

I prefer the second approach for long-term maintainability, provided the failure reason is stored reliably.

## **12.3 Monitoring and account configuration flags are not enforced**

Your account configuration includes:

```
{
    "enabled": true,
    "monitoringEnabled": true,
    "conversionEnabled": false,
    "broadcastingEnabled": true
}
```

However, the current code does not consistently enforce these flags.

| Setting               | Actual implementation                              |
| --------------------- | -------------------------------------------------- |
| `enabled`             | Enforced by ClientManager startup                  |
| `monitoringEnabled`   | Not checked by ListenerManager/EventRouter         |
| `conversionEnabled`   | Not checked by BatchBuilder/ConverterSender        |
| `broadcastingEnabled` | Used when selecting fallback broadcasting accounts |

This is significant in a multi-account environment.

For example, an account with `monitoringEnabled: false` still receives the monitoring event handler.

Likewise, `conversionEnabled: false` does not prevent its use as the configured converter account.

The current conversion sender chooses the account specified in the converter configuration and checks whether it is enabled, but does not check its `conversionEnabled` property.

These configuration flags currently give the impression of functionality that is not fully implemented.

## **12.4 BroadcastTaskCreator can create tasks for an unsuitable account**

File:

`src/modules/broadcast/BroadcastTaskCreator.js`

The destination's `ownerAccountId` takes precedence.

The fallback broadcasting account is only used if the destination has no owner account.

However, the code does not verify that the explicitly assigned owner account:

- Is enabled.
- Has `broadcastingEnabled: true`.
- Has a connected Telegram client.

This can create tasks that will subsequently fail because the assigned client is unavailable.

A better approach is to validate account eligibility when creating the task.

## **12.5 Processing tasks can become permanently stuck**

File:

`src/modules/broadcast/BroadcastWorker.js`

The worker changes task status to:

```
PROCESSING
```

before executing the Telegram operation.

Consider:

1. A task becomes PROCESSING.
2. The application crashes.
3. MongoDB retains the PROCESSING status.
4. The application restarts.
5. The worker only queries QUEUED tasks.

There is no corresponding stale-task recovery mechanism in BroadcastWorker.

Consequently, that task may remain stuck indefinitely.

This is different from MediaDownloader, which already has processing recovery.

**Recommended improvement:** Add a processing timeout and recovery mechanism for broadcast tasks.

For example:

```
PROCESSING for too long
          |
          v
Check whether Telegram send succeeded
          |
          +---- Confirmed success → COMPLETED
          |
          +---- Confirmed failure → QUEUED / FAILED
```

The success check matters because blindly retrying an interrupted send can publish duplicates.

The same general consideration applies to conversion batches that remain `SENT` without receiving a response.

## **12.6 Conversion response correlation is insufficient**

Currently, ConverterListener finds a batch using:

```
{
    status: "SENT",
    converterAccountId: accountId
}
```

It does not verify that the incoming response is actually associated with the batch's recorded request message ID.

This creates a potential delayed-response problem.

Example:

```
Batch A sent
    |
Batch A completed
    |
Batch B sent
    |
Late response for Batch A arrives
```

The late response may be processed against Batch B if the sender account and converter match.

**Recommended improvement:** Correlate responses with the request message ID and, where supported by the converter bot, its reply relationship.

Also consider storing a provider-specific response timeout and retry policy.

## **12.7 Broadcast task creation is not fully idempotent**

BroadcastTaskCreator performs two operations:

1. Inserts BroadcastTask records.
2. Updates Link.broadcastStatus.

If the application crashes between these operations, the Link can remain:

```
broadcastStatus = NOT_CREATED
```

even though tasks have already been inserted.

When the worker restarts, it may create those tasks again.

There is no unique database index preventing duplicate tasks for the same Link/destination combination.

**Recommended improvement:**

- Add an appropriate unique compound index.
- Use idempotent upserts or a transaction where suitable.
- Handle duplicate-key errors explicitly.

This becomes increasingly important as the system grows.

## **12.8 Media download and broadcast timeout behaviour**

The media architecture is generally good, but there is a subtle distinction:

A broadcast task waiting for media in `PENDING` state can be deferred indefinitely until the downloader actually claims the record.

The 240-second broadcast timeout only applies after the download has entered `PROCESSING` and has a valid start timestamp.

That is intentional according to the code comments, but it means a stalled downloader queue can leave broadcast tasks waiting longer than expected.

A separate maximum queue-wait policy could improve predictability.

## **12.9 History synchronization has some edge cases**

File:

`src/modules/history/HistorySyncModule.js`

The module finds the latest stored message ID in the Message collection and uses it as its historical stopping point.

However:

- Message is a capped collection.
- Only messages containing extracted URLs are stored by MonitoringModule.
- Live event processing can occur while historical synchronization is underway.
- Message does not have a unique compound index preventing duplicate records.

The result is that the history checkpoint is not a dedicated, durable per-channel synchronization checkpoint.

I would eventually introduce a separate synchronization-state model containing:

```
sourceChannelId
lastProcessedMessageId
lastSyncAt
syncStatus
```

This would make history synchronization more reliable and independent of the message cache.

## **12.10 Shutdown and timer handling**

There are a few lifecycle concerns:

- DeletionWorker schedules an immediate execution using `setTimeout`, but does not retain that timeout ID for cancellation.
- Some workers do not explicitly wait for an active processing cycle to finish before shutdown.
- The CLI's startup-error cleanup does not explicitly disconnect MongoDB.
- MediaDownloader has more comprehensive shutdown handling than the other workers.

I would standardize worker lifecycle management around:

```
start()
stop()
run()
isRunning
```

with optional graceful draining where necessary.

# **13. Configuration analysis — how your actual configuration controls the application**

Your uploaded configuration is more than a collection of settings. It defines the operational topology of the automation.

Here is how the five configuration files interact.

## **13.1&#x20;**`accounts.json`

Defines Telegram identities and their capabilities.

Conceptually:

```
Account
├── JitendraNath
│   ├── Enabled
│   ├── Monitoring enabled
│   ├── Conversion enabled
│   └── Broadcasting disabled
│
└── NimbaRam
    ├── Enabled
    ├── Monitoring enabled
    ├── Conversion disabled
    └── Broadcasting enabled
```

The current converter definitions assign conversion requests to JitendraNath, while destinations assign broadcasting to NimbaRam.

This is a useful separation of account responsibilities, although the capability flags need enforcement.

## **13.2&#x20;**`source-channels.json`

Defines:

- Which source channels are monitored.
- Which account owns historical synchronization.
- Whether historical synchronization is enabled.
- How many historical messages to fetch.
- Whether media downloads are allowed.
- Which destination channels receive the source's links.

The `broadcastTo` field is especially important for routing.

## **13.3&#x20;**`destination-channels.json`

Defines:

- Destination Telegram channel ID.
- Owning Telegram account.
- Allowed link providers.
- Automatic deletion period.
- Broadcasting limits.

This is where the broadcasting topology is configured.

## **13.4&#x20;**`providers.json`

Defines domain aliases and their canonical provider names.

Currently, the TeraBox domain aliases are configured here.

This file serves a different purpose from the converter definitions in `config.json`:

- `providers.json` handles URL normalization.
- `config.json.converters` handles provider identification and bot communication.

Both are needed for the current implementation.

## **13.5&#x20;**`config.json`

Contains application-wide settings, including:

| Setting                            | Current value | Purpose                       |
| ---------------------------------- | ------------- | ----------------------------- |
| `batchSize`                        | 10            | Links per conversion batch    |
| `pollInterval`                     | 15 sec        | General worker polling        |
| `historySyncEnabled`               | true          | Enable historical sync        |
| `historySyncDefaultLimit`          | 100           | Default history limit         |
| `mediaDownloadEnabled`             | true          | Global media-download switch  |
| `mediaDownloadConcurrency`         | 1             | Simultaneous download groups  |
| `mediaMaxAttempts`                 | 2             | Download attempts             |
| `mediaProcessingTimeoutSeconds`    | 900           | Stale download timeout        |
| `broadcastMediaWaitTimeoutSeconds` | 240           | Maximum media processing wait |
| `autoDeletionCheckIntervalMinutes` | 60            | Deletion polling interval     |
| `systemSummaryIntervalMinutes`     | 5             | Diagnostic reporting interval |

A few settings exist but are not currently used by the operational code, notably `conversionTimeoutSeconds`.

Also, the Joi dependency is present in `package.json`, but I did not find an implemented Joi-based configuration validation layer.

This means malformed or incompatible configuration values can reach the workers without a central validation step.

# **14. Logging and diagnostics architecture**

Two components handle operational visibility.

## **Logger**

File:

`src/core/logging/Logger.js`

The Logger:

- Captures console output.
- Writes application logs to disk.
- Uses Winston.
- Supports configurable log levels.
- Tracks the latest error.
- Deletes expired log files.
- Maintains a separate execution log.

The current retention configuration is five days.

## **SystemSummaryWorker**

File:

`src/modules/diagnostics/SystemSummaryWorker.js`

Every five minutes, it collects:

- Connected Telegram accounts.
- Media queue status.
- Conversion batch statistics.
- Broadcast task statistics.
- Deletion task statistics.
- FloodWait events.
- Memory usage.
- Application uptime.
- Last recorded error.
- Worker running status.

It writes a system summary file under:

```
logs/
```

One detail: `overwriteSummaryLogs: true` means the current summary file is overwritten on each update rather than continuously appended.

The worker also records the latest summary interval's completed/failed counts.

This is a useful operational monitoring layer, although it is file-based rather than a dashboard or centralized metrics service.

# **15. Architectural strengths and weaknesses**

My assessment of the current architecture:

| Area                                       | Assessment                       |
| ------------------------------------------ | -------------------------------- |
| Module separation                          | Good                             |
| Central Telegram client management         | Good                             |
| MongoDB-based processing                   | Good                             |
| Separate media/conversion/broadcast states | Good                             |
| Media download recovery                    | Good                             |
| Account-level FloodWait coordination       | Good                             |
| Provider-based conversion                  | Good                             |
| Source-to-destination routing              | Good                             |
| Broadcasting rate limits                   | Good                             |
| Automatic deletion                         | Good                             |
| Configuration validation                   | Needs improvement                |
| Conversion response matching               | Needs correction                 |
| Broadcast recovery                         | Needs improvement                |
| Duplicate task prevention                  | Needs improvement                |
| Account capability enforcement             | Incomplete                       |
| Multi-instance concurrency safety          | Limited                          |
| Automated test coverage                    | Insufficient in uploaded project |

The overall architecture is reasonable for a single-process, multi-account automation platform.

However, it is not yet a fully fault-tolerant distributed processing system.

MongoDB provides persistent state, but the application still relies on in-memory worker locks and timers. Running multiple application instances could result in duplicate processing because the workers do not all have distributed locking.

# **16. What happens in a real-world scenario — complete execution timeline**

Let's put everything together.

Suppose a new message appears in one of your configured source channels.

DeletionWorkerDestination ChannelBroadcastWorkerBroadcastTaskCreatorConverter BotBatchBuilderMediaDownloaderMongoDBMonitoringModuleEventRouterTelegramDeletionWorkerDestination ChannelBroadcastWorkerBroadcastTaskCreatorConverter BotBatchBuilderMediaDownloaderMongoDBMonitoringModuleEventRouterTelegram#chatgpt-mermaid-\_r_1ao\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_1ao\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_1ao\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_1ao\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_1ao\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_1ao\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_1ao\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_1ao\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_1ao\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_1ao\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_1ao\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_1ao\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_1ao\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_1ao\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_1ao\_ p{margin:0;}#chatgpt-mermaid-\_r_1ao\_ .actor{stroke:rgb(31, 78, 148);fill:rgb(9, 23, 44);stroke-width:1;}#chatgpt-mermaid-\_r_1ao\_ rect.actor.outer-path[data-look="neo"]{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_1ao\_ rect.note[data-look="neo"]{stroke:rgb(58, 132, 63);fill:rgb(48, 48, 48);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_1ao\_ text.actor>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_1ao\_ .actor-line{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_1ao\_ .innerArc{stroke-width:1.5;stroke-dasharray:none;}#chatgpt-mermaid-\_r_1ao\_ .messageLine0{stroke-width:1.5;stroke-dasharray:none;stroke:rgb(154, 154, 154);}#chatgpt-mermaid-\_r_1ao\_ .messageLine1{stroke-width:1.5;stroke-dasharray:2,2;stroke:rgb(154, 154, 154);}#chatgpt-mermaid-\_r_1ao\_ [id$="-arrowhead"] path{fill:rgb(154, 154, 154);stroke:rgb(154, 154, 154);}#chatgpt-mermaid-\_r_1ao\_ .sequenceNumber{fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_1ao\_ [id$="-sequencenumber"]{fill:rgb(154, 154, 154);}#chatgpt-mermaid-\_r_1ao\_ [id$="-crosshead"] path{fill:rgb(154, 154, 154);stroke:rgb(154, 154, 154);}#chatgpt-mermaid-\_r_1ao\_ .messageText{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_1ao\_ .labelBox{stroke:rgba(255, 255, 255, 0.15);fill:rgb(0, 0, 0);filter:none;}#chatgpt-mermaid-\_r_1ao\_ .labelText,#chatgpt-mermaid-\_r_1ao\_ .labelText>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_1ao\_ .loopText,#chatgpt-mermaid-\_r_1ao\_ .loopText>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_1ao\_ .sectionTitle,#chatgpt-mermaid-\_r_1ao\_ .sectionTitle>tspan{fill:rgb(237, 237, 237);stroke:none;}#chatgpt-mermaid-\_r_1ao\_ .loopLine{stroke-width:2px;stroke-dasharray:2,2;stroke:rgba(255, 255, 255, 0.15);fill:rgba(255, 255, 255, 0.15);}#chatgpt-mermaid-\_r_1ao\_ .note{stroke:rgb(58, 132, 63);fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_1ao\_ .noteText,#chatgpt-mermaid-\_r_1ao\_ .noteText>tspan{fill:rgb(237, 237, 237);stroke:none;font-weight:normal;}#chatgpt-mermaid-\_r_1ao\_ .activation0{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-\_r_1ao\_ .activation1{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-\_r_1ao\_ .activation2{fill:rgb(48, 48, 48);stroke:hsl(0, 0%, 8.8235294118%);}#chatgpt-mermaid-\_r_1ao\_ .actorPopupMenu{position:absolute;}#chatgpt-mermaid-\_r_1ao\_ .actorPopupMenuPanel{position:absolute;fill:rgb(9, 23, 44);box-shadow:0px 8px 16px 0px rgba(0,0,0,0.2);filter:drop-shadow(3px 5px 2px rgb(0 0 0 / 0.4));}#chatgpt-mermaid-\_r_1ao\_ .actor-man circle,#chatgpt-mermaid-\_r_1ao\_ line{fill:rgb(9, 23, 44);stroke-width:2px;}#chatgpt-mermaid-\_r_1ao\_ g rect.rect{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_1ao\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_1ao\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_1ao\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_1ao\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_1ao\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_1ao\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_1ao\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_1ao\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}par[Media processing][Conversion processing]New source messageProcess messageExtract and identify URLsSave Message and Link recordsStart downloader if media pendingDownload original attachmentMedia bytesUpdate media statusFind pending linksCreate conversion batchSend batchConverted URL responseUpdate converted LinkFind completed conversionsCreate destination tasksRetrieve queued tasksCheck media and broadcast limitsPublish media or textSent message IDMark broadcast completedSchedule deletionFind expired deletion tasksDelete published messageMark deletion completed

Notice that media downloading and URL conversion can happen independently.

They eventually converge at the broadcasting stage.

### **Example timing**

| Time                    | Event                                                |
| ----------------------- | ---------------------------------------------------- |
| T+0                     | Source message arrives                               |
| T+1                     | URLs extracted and Links created                     |
| T+2                     | Media downloader claims media                        |
| T+5–15                  | BatchBuilder creates a batch when enough links exist |
| T+15 onwards            | Converter response received and processed            |
| Next worker cycle       | Broadcast tasks created                              |
| Next worker cycle       | Broadcasting begins when limits permit               |
| After configured period | Published message is deleted                         |

These are illustrative timings, not guaranteed execution times. Actual timings depend on polling intervals, batch availability, Telegram responses and configured limits.

# **17. Recommended improvement order**

I would not recommend rewriting the entire platform. Its current modular architecture is worth retaining.

Instead, I would improve it incrementally.

**Phase 1 — Correctness**

Highest priority

1. Fix ObjectId/string comparison in ConverterListener.
2. Standardize conversion failure states.
3. Validate converter response completeness.
4. Implement request/response correlation.
5. Enforce account capability flags.
6. Validate broadcaster account assignments.

**Phase 2 — Reliability**

High priority

1. Add BroadcastTask recovery.
2. Add ConversionBatch timeout and recovery.
3. Prevent duplicate task creation.
4. Add persistent history checkpoints.
5. Improve graceful shutdown.
6. Add maximum media queue-wait handling.

**Phase 3 — Architecture**

Medium priority

1. Introduce centralized configuration validation.
2. Standardize worker lifecycle management.
3. Separate application orchestration from CLI.
4. Introduce structured error categories.
5. Improve provider abstraction.
6. Add database-backed worker locking if multiple instances are required.

**Phase 4 — Observability and testing**

Long-term

1. Add unit tests for each module.
2. Add integration tests for the complete pipeline.
3. Add failure and restart simulation tests.
4. Add queue-age monitoring.
5. Add conversion success-rate reporting.
6. Add a system dashboard.

## **18. Additional observations from the uploaded code**

A few smaller but relevant findings:

- `conversionTimeoutSeconds` is configured but not implemented in the conversion worker.
- `package.json` defines `test:phase3-4`, but the referenced `test/phase3-4.test.js` file is not present in the uploaded ZIP.
- `BroadcastWorker` uses hardcoded message promotional text rather than configurable templates.
- `Message` records are not permanently retained because the collection is capped.
- `MediaCleanupWorker` uses hardcoded storage thresholds rather than configuration values.
- `BroadcastTaskCreator`, `BatchBuilder` and other timer-based workers use in-process scheduling.
- The current project is CommonJS-based, using Node.js and GramJS (`telegram` package), with Mongoose for MongoDB.

**Security observation:** Your `accounts.json` contains actual account phone numbers. Avoid sharing that file publicly without redacting them. Continue protecting `.env` and Telegram session files as authentication credentials.

# **19. My final architectural assessment**

# **TeleAuto Platform**

Architecture assessment · Uploaded codebase

# **Good foundation**

The codebase has a clear separation of responsibilities and a sensible database-driven pipeline. Its main weaknesses are state consistency, crash recovery, response correlation and incomplete enforcement of configuration.

**Most important architectural decision**

MongoDB acts as the central coordination layer between independently running workers.

**Most important technical risk**

A worker can complete its own operation incorrectly or leave records in an inconsistent state without another worker necessarily detecting the problem.

**Most important improvement**

Standardize processing states and make every pipeline stage recoverable and idempotent.

## **20. How I suggest we approach further development**

Before changing anything, I recommend treating the current implementation as the baseline architecture.

For future development, we should follow these principles:

1. Preserve existing working functionality.
2. Understand the complete call chain before modifying a module.
3. Keep modules responsible for one clear task.
4. Maintain backward compatibility with existing MongoDB records where possible.
5. Make database state transitions explicit.
6. Ensure retries cannot accidentally create duplicate Telegram messages.
7. Test changes against both normal operation and interrupted execution.
8. Prefer complete file replacements when modifying existing files, with the original project structure preserved.

**One thing I would particularly avoid:** adding more features on top of the current conversion pipeline before fixing its response matching and state consistency. Those issues can undermine everything downstream.

**Suggested next step:** We should create a detailed module-by-module execution reference, starting with `MonitoringModule → MediaDownloader → BatchBuilder → ConverterSender → ConverterListener → BroadcastTaskCreator → BroadcastWorker`. That would give us an exact understanding of every function, its caller, its database changes and its downstream dependencies before we modify the project.
