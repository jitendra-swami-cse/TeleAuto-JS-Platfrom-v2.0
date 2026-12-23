<!-- # Let's Create a Readme.md file for a noob / new developer who want to use this project.

## What should explain -->

- <!-- Link to get API id and API Hash from telegram - https://my.telegram.org/auth?to=apps -->

# Note - this repo is working as teseted in 07 Dec 2026

Ok i have read your answer it is really good and deep but as it is too long and some recommendations are not clear so please let me tell you my thoughts about your recommendations-
you said - "I would fix your project in this order rather than changing everything simultaneously." that is right way, let's talk about phases

Phase 1 — Fix immediate production problems
Highest priority

- "Start MediaDownloader during startup when pending records exist." yes start MediaDownloader but only if pending records exists
- "Add recovery for stale processing records." yes it is needed.
- "Add a maximum media-wait deadline to BroadcastWorker." but this media-wait is only after media starts downloading suppose if media isn't started downloading and your media-wait deadline is already reached that will be another bug intorduced by us and that won't be even found, so media-wait deadline after downloading started.
- "Add a MediaDownloader execution lock." i actually can't understand what you mean by this?
- "Add configurable download concurrency." yes that must be configurable but tell me if more than one download runs cocurrently the account wouldn't get flagged if not flagged than i am ok with limited councurrent downloads.

Phase 2 — Improve reliability

- "Correct media filename generation." i thought about that already but that have a big problem suppose 2 different channels have a message at same time than how could 2 media files have the same name in same folder, and hence i used this naming.
- "Introduce explicit media status fields." yes that will be best.
- "Improve download error logging." yes i like this naming
- "Await asynchronous event processing." i actually can't understand what you mean by this?
- "Add account and client lifecycle diagnostics." yes but i think this is not necessary so think about this again.

Phase 3 — Establish testing infrastructure About this phase 3 and next phase 4 how do we are going to do this please tell me in simple words.

- [x] Test Monitoring independently.
- [x] Test MediaDownloader independently.
- [x] Test Conversion independently.
- [x] Test Broadcast independently.
- [x] Test complete pipeline.
- [x] Verify restart recovery using pending database records.

Phase 4 — Validate production behavior

- [x] Test image downloading.
- [x] Test video downloading.
- [x] Test multiple links in one Telegram message.
- [x] Test multiple destination channels.
- [x] Test application restart during media downloading.
- [x] Test Telegram FloodWait handling.

"10. My final architectural recommendation" please explain about this in simple words

Ok we will go as this but i want you to do phase 1 and phase 2 in one go and give me updated zip than we will go for phase 3 & pase 4 in one go and yes media download concurrency should be global. ok do phase 1 & phase 2 and give me updated files zip.

.

i attached the current state files zip please analyze in this app one most important thing i forgot to implement that is i want broadcasting limits (configurable) global, accountwise and destinationChannel wise in app, all must be working. and there are so many documentation files which are not updated and making confusions so you can use them as reference to create new files but they are not reliable so please create some documentations like how to use, all cofiguration document, and some documents for developers for future debugging and new feature implemetation, and tell me which files / documentation files i should remove. Note please be carefull this project's current working is satisfactorily good so do not break any functionality and please do not give any code for migration from old to new just give me files which should update in a zip file i will replace them and start the project again do not give me unnecessary extra files

I wan tsome more impovements in this program -

1. log file getting too large is there any suggestion from you - there are so many this type of logs as given below ->
   2026-12-08 15:13:52.111 [INFO] [BroadcastWorker] Task 6b17cd6a7815e674ab7d15e7 deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   2026-12-08 15:13:52.119 [INFO] [BroadcastWorker] Task 6b17cd6a7815e674ab7d15ec deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   2026-12-08 15:13:52.128 [INFO] [BroadcastWorker] Task 6b17cd6a7815e674ab7d15ed deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   2026-12-08 15:13:52.136 [INFO] [BroadcastWorker] Task 6b17cd6a7815e674ab7d15fe deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   2026-12-08 15:13:52.143 [INFO] [BroadcastWorker] Task 6b17cd6a7815e674ab7d15ff deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   2026-12-08 15:13:52.150 [INFO] [BroadcastWorker] Task 6b17cd6a7815e674ab7d1604 deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   2026-12-08 15:13:52.157 [INFO] [BroadcastWorker] Task 6b17cd6a7815e674ab7d1605 deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   2026-12-08 15:13:52.164 [INFO] [BroadcastWorker] Task 6b17cd797815e674ab7d1663 deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   2026-12-08 15:13:52.171 [INFO] [BroadcastWorker] Task 6b17cd797815e674ab7d1664 deferred by global limit: minimum gap not reached (0.02 minutes); retry at 2026-12-08T09:43:53.298Z.
   Please do make some how shorter log files and this information is not even readable or helpful in any way in production or in development

2. logs uses time in a format which is complex to read use a simple format like at yyyy-mm-dd hh-mm-ss [INFO]
3. don't write all excution logs in one file instead create a new log file for each execution and delete them as config deleteLogFilesAfterDays: 5 and these log file naming should be somewhat like yyyy-MM-dd hh-mm.

4. This is about system summary which is currently somewhat like below -
   ================ TELEAUTO SYSTEM SUMMARY ================
   Time: 2026-12-08T09:48:48.673Z | Interval: 5 minute(s)
   ACCOUNTS Connected 2/2 | Disconnected 0
   WORKERS Media STOPPED | Conversion RUNNING | TaskCreator RUNNING | Broadcast RUNNING | Deletion RUNNING | Cleanup RUNNING
   MEDIA Pending 0 | Processing 0 | Active 0/1 | Completed 65 | Failed 1
   MEDIA WINDOW Completed +12 | Failed +0
   MONITORING New links recorded in interval: 12
   CONVERSION Created 0 | Sent 0 | Completed 6 | Failed 0
   CONV WINDOW Completed +1 | Failed +0
   BROADCAST Queued 58 | Processing 0 | Completed 62 | Failed 0
   BRD WINDOW Completed +20 | Failed +0
   DELETION Pending 59 | Completed 3 | Failed 0
   TELEGRAM API FloodWait events in interval: 0
   SYSTEM RSS 102.0 MB | Uptime 0h 15m 2s
   LAST ERROR None recorded
   ==========================================================
   first instead of Time i want StartTime and currentTime and time different in minutes that is program is running for 15 minutes or 25 minutes
   don't need Interval
   and what "MEDIA" means is it MEDIA Download or anything else please give meaning ful names
   what does MEDIA WINDOW, CONV WINDOW and BRD WINDOW stands for

5. when program starts a file named as yyyy-MM-dd HH-mm TeleAutoSystemSummary.log must be created in logs folder with initial summary at apropriate instance, and after that till the program executing after each time interval (config.json) that file must get updated with new updated summary (configurable option overwriteSummaryLogs :true or if false then append the summary each time other wise overwrite.)

# Logging system upgrade

I want to change some things in the current logging system

1. Current logging system is best for developer enviornment but the time format is not easy to understand so change that -
   first i don't know which time zone it is using but i want it to be in india time
   second current time is in format -> 2026-12-08 15:13:52.171 , i want in format -> HH:MM:SS dd-mm-yyyy
   Tell me What "SYSTEM RSS" and "Inteval" means here in system symmary
2. Broadcast Worker logs each and every deferred task that actually clutters the terminal is there any solution you have for that as i don't need that task id in terminal only the number of deferred task is usefull not the id.
3. Current logging system is best for developer enviornment but not for production environment for that i want you to suggest me best what i suggent is logging should looks like a stable in which only the variable should change like ( But i want you to research other code bases on github and suggest me the best. after that edit the code base and give me update code files zip so i will replace them in my code base)
   on 15:13:52 08-12-2026 the CLI should be as given below ->

- This is about system summary which is currently somewhat like below -
  ================ TELEAUTO SYSTEM SUMMARY ================
  Started at: 15:13:52 08-12-2026 | Interval: 5 minute(s)
  SYSTEM RSS 102.0 MB | Uptime 0h 15m 2s
  ACCOUNTS Connected 2/2 | Disconnected 0
  WORKERS ----->
  MediaDownloader - STOPPED for 2 minutes 0 seconds
  LinkConverter - RUNNING for 1 minutes 15 seconds
  TaskCreator - RUNNING for 2 minutes 0 seconds
  BroadcastWorker - RUNNING for 1 minutes 15 seconds
  Deletion - RUNNING STOPPED for 2 minutes 0 seconds
  Cleanup - RUNNING STOPPED for 3 minutes 0 seconds

  Status ----->
  Media download Pending - 0 | Processing - 0 | Active - 0/1 | Completed 65 | Failed 1
  MONITORING New links recorded in interval: 12
  CONVERSION Converted 0 | Sent 0 | Completed 6 | Failed 0
  BROADCAST Queued 58 | Processing 0 | Completed 62 | Failed 0
  DELETION Pending 59 | Completed 3 | Failed 0
  TELEGRAM API FloodWait events in interval: 0
  LAST ERROR None recorded

  -=-=-=- last 5 lines of dev logs -=-=-=-=-
  15:08:52.111 08-12-2026 [INFO] [BroadcastWorker] 7 Tasks deferred by global limit: minimum gap not reached (0.02 minutes); retry at 15:15:52 08-12-2026.
  .
  . here 4 more line of dev logs
  .
  .
  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-
  ==========================================================

  After one second only the variable should be updated and the logs will look like as below

  ================ TELEAUTO SYSTEM SUMMARY ================
  Started at: 15:13:53 08-12-2026 | Interval: 5 minute(s)
  SYSTEM RSS 102.0 MB | Uptime 0h 15m 3s
  ACCOUNTS Connected 2/2 | Disconnected 0
  WORKERS ----->
  MediaDownloader - STOPPED for 2 minutes and starts again after 1 minutes 59 seconds
  LinkConverter - RUNNING for 1 minutes 17 seconds
  TaskCreator - RUNNING for 2 minutes 2 seconds
  BroadcastWorker - RUNNING for 1 minutes 16 seconds
  Deletion - STOPPED for 2 minutes and starts again after 1 minutes 59 seconds
  Cleanup - STOPPED for 3 minutes and starts again after 2 minutes 59 seconds

  Status ----->
  Media download Pending - 0 | Processing - 0 | Active - 0/1 | Completed 65 | Failed 1
  MONITORING New links recorded in interval: 14
  CONVERSION Converted 0 | Sent 0 | Completed 6 | Failed 0
  BROADCAST Queued 58 | Processing 0 | Completed 62 | Failed 0
  DELETION Pending 59 | Completed 3 | Failed 0
  TELEGRAM API FloodWait events in interval: 0
  LAST ERROR None recorded

  -=-=-=- last 5 lines of dev logs -=-=-=-=-
  15:13:53.111 08-12-2026 [INFO] [BroadcastWorker] 7 Tasks deferred by global limit: minimum gap not reached (0.02 minutes); retry at 15:15:52 08-12-2026.
  .
  . here 4 more line of dev logs
  .
  .
  -=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-
  ==========================================================
