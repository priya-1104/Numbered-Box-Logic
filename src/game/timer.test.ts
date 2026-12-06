import { formatElapsedTime, GameTimer } from './timer';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Timer test failed: ${message}`);
  }
}

// 1. Starts in IDLE and ignores ticks until started
{
  const timer = new GameTimer();
  assert(timer.getStatus() === 'IDLE', 'Initial status must be IDLE');
  assert(timer.getElapsedSeconds() === 0, 'Initial elapsed time must be 0');
  assert(!timer.tick(1.5), 'Ticks while IDLE must be ignored');
  assert(timer.getElapsedSeconds() === 0, 'Elapsed time must remain 0 while IDLE');
}

// 2. Starts when game begins, tracks elapsed playing time, and reports whole-second rollovers
{
  const timer = new GameTimer();
  timer.start();
  assert(timer.getStatus() === 'RUNNING' && timer.isRunning(), 'Status must be RUNNING after start');
  assert(!timer.tick(0.4), '0.4s does not roll over whole second');
  assert(timer.getWholeSeconds() === 0, 'Whole seconds still 0 at 0.4s');
  assert(timer.tick(0.7), 'Crossing 1.0s rolls over whole second');
  assert(timer.getWholeSeconds() === 1, 'Whole seconds should be 1 at 1.1s');
  assert(Math.abs(timer.getElapsedSeconds() - 1.1) < 1e-9, 'Exact elapsed should be 1.1s');
}

// 3. Pauses when game is paused and resumes from exact elapsed time
{
  const timer = new GameTimer();
  timer.start();
  timer.tick(2.4);
  assert(timer.pause(), 'pause() should succeed from RUNNING');
  assert(timer.getStatus() === 'PAUSED' && timer.isPaused(), 'Status must be PAUSED');
  assert(!timer.tick(5.0), 'Ticks while PAUSED must be ignored');
  assert(Math.abs(timer.getElapsedSeconds() - 2.4) < 1e-9, 'Elapsed time stays frozen while paused');

  assert(timer.resume(), 'resume() should succeed from PAUSED');
  assert(timer.getStatus() === 'RUNNING', 'Status must return to RUNNING after resume');
  assert(timer.tick(0.8), 'Crossing 3.0s after resume triggers rollover');
  assert(timer.getWholeSeconds() === 3, 'Whole seconds should be 3 at 3.2s');
}

// 4. Stops when game ends (victory or game over) and prevents resume/ticks until restarted
{
  const timer = new GameTimer();
  timer.start();
  timer.tick(12.6);
  assert(timer.stop(), 'stop() should succeed from RUNNING');
  assert(timer.getStatus() === 'STOPPED' && timer.isStopped(), 'Status must be STOPPED');
  assert(!timer.tick(4.0), 'Ticks after stop() must be ignored');
  assert(!timer.resume(), 'resume() after stop() must be rejected');
  assert(timer.getWholeSeconds() === 12, 'Whole seconds stay frozen after stop()');

  // Stop from PAUSED state (e.g. ending while paused)
  timer.start();
  timer.tick(3.5);
  timer.pause();
  assert(timer.stop(), 'stop() should succeed from PAUSED');
  assert(timer.isStopped(), 'Status must be STOPPED');
  assert(timer.getWholeSeconds() === 3, 'Elapsed remains 3s');

  // Restarting via start() clears elapsed back to 0 and runs
  timer.start();
  assert(timer.isRunning() && timer.getElapsedSeconds() === 0, 'start() restarts fresh from 0');
}

// 5. Formatting helper handles standard and edge inputs cleanly
{
  assert(formatElapsedTime(0) === '00:00', 'Formats 0s as 00:00');
  assert(formatElapsedTime(9) === '00:09', 'Formats single-digit seconds');
  assert(formatElapsedTime(65) === '01:05', 'Formats minutes and seconds');
  assert(formatElapsedTime(65.9) === '01:05', 'Floors fractional seconds cleanly');
  assert(formatElapsedTime(3661) === '1:01:01', 'Formats hours when >= 3600s');
  assert(formatElapsedTime(-10) === '00:00', 'Clamps negative values to 00:00');
}

console.log('All GameTimer unit tests passed.');
