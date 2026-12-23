TELEAUTO LOGGING UPGRADE
=======================

This ZIP contains only the files changed for the logging/dashboard upgrade.
It is not a full replacement of your entire TeleAuto project.

HOW TO APPLY
------------
1. Stop TeleAuto.
2. Extract this ZIP into your TeleAuto project root.
3. Allow the existing directory structure to merge and overwrite the matching files.
4. Keep your existing .env, Telegram sessions, accounts.json, channel configuration,
   database, and media files unchanged.
5. Start TeleAuto normally with: npm start

FILES INCLUDED
--------------
src/core/logging/Logger.js
src/modules/diagnostics/SystemSummaryWorker.js
src/modules/broadcast/BroadcastWorker.js
src/modules/broadcast/DeletionWorker.js
src/modules/broadcast/BroadcastTaskCreator.js
src/modules/conversion/BatchBuilder.js
src/modules/media/MediaCleanupWorker.js
src/modules/media/MediaDownloader.js
src/config/config.json
docs/LOGGING_AND_SUMMARY.md

WHAT CHANGED
------------
- Explicit Asia/Kolkata (IST, UTC+05:30) timestamps.
- Human-readable timestamp format: HH:mm:ss dd-mm-yyyy.
- Live terminal dashboard redraws every 1 second in an interactive terminal.
- MongoDB-backed metrics refresh every 5 seconds by default.
- Summary-file reporting interval remains 5 minutes by default.
- Dashboard shows the last five non-debug log lines.
- Debug-level per-task details are written to the execution log when
  logLevel=debug, and are not copied into the terminal dashboard.
- Broadcast deferrals are summarized by count and reason, without task IDs.
- Scheduled workers show IDLE and a real next-run countdown; the media downloader
  is shown as STOPPED when its demand-driven queue is empty.
- No new npm dependencies were added.

NEW CONFIGURATION SETTINGS
--------------------------
"systemSummaryDashboardRefreshSeconds": 1
"systemSummaryDataRefreshSeconds": 5

The existing "systemSummaryIntervalMinutes": 5 still controls the summary-file
snapshot/reporting window. It is not the dashboard redraw interval.

DASHBOARD DISABLE
-----------------
Set environment variable TELEAUTO_DISABLE_DASHBOARD=1 to disable the live
terminal dashboard. The execution log file and summary file will continue to
be written. When stdout is not an interactive terminal, the dashboard is
also disabled automatically.

VALIDATION
----------
All JavaScript files passed Node.js syntax checks, and config.json passed JSON
parsing. This source ZIP does not include node_modules, MongoDB credentials,
or Telegram sessions, so a live Telegram/MongoDB integration test must be run
in your own environment after replacing the files.
