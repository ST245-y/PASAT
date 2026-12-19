
const LEVELS = {
  1: {
    duration: 120000,
    startingInterval: 2400,
    speedIncrease: 0.05,
    slowdown: 0.05,
    minInterval: 900,
    maxInterval: 4000
  },

  2: {
    duration: 120000,
    startingInterval: 1600,
    speedIncrease: 0.07,
    slowdown: 0.05,
    minInterval: 500,
    maxInterval: 3000
  }
};

const BREAK_DURATION = 10;
const FEEDBACK_DURATION = 250;

const elements = {
  startButton: document.getElementById("start-button"),
  score: document.getElementById("score"),
  numberDisplay: document.getElementById("number-display"),
  keypad: document.getElementById("keypad"),
  timer: document.getElementById("timer"),

  breakOverlay: document.getElementById("break-overlay"),
  breakTitle: document.getElementById("break-title"),
  breakMessage: document.getElementById("break-message"),
  breakCountdown: document.getElementById("break-countdown"),

  endOverlay: document.getElementById("end-overlay"),
  finalScore: document.getElementById("final-score"),
  finalStats: document.getElementById("final-stats"),
  playAgain: document.getElementById("play-again")
};

const state = {
  running: false,
  level: 1,

  score: 0,
  correct: 0,
  incorrect: 0,
  missed: 0,

  currentNumber: null,
  previousNumber: null,
  correctAnswer: null,

  hasPair: false,
  answered: true,

  interval: LEVELS[1].startingInterval,
  consecutiveCorrect: 0,

  stimulusTime: 0,
  levelEndTime: 0,

  stimulusTimeout: null,
  clockInterval: null,
  breakInterval: null,
  transitionTimeout: null,

  flashTimers: new Map(),
  audioContext: null
};

// --------------------------------------------------
// GAME INITIALIZATION
// --------------------------------------------------

function startGame() {
  stopAllTimers();

  state.running = true;
  state.level = 1;

  state.score = 0;
  state.correct = 0;
  state.incorrect = 0;
  state.missed = 0;

  elements.score.textContent = "0";
  elements.numberDisplay.textContent = "—";

  elements.endOverlay.classList.add("hidden");
  elements.breakOverlay.classList.add("hidden");

  elements.endOverlay.setAttribute("aria-hidden", "true");
  elements.breakOverlay.setAttribute("aria-hidden", "true");

  elements.startButton.textContent = "Restart";

  clearAllFlashes();
  startLevel(1);
}

function startLevel(levelNumber) {
  if (!state.running) return;

  stopStimulusTimer();

  state.level = levelNumber;

  const settings = LEVELS[levelNumber];

  state.interval = settings.startingInterval;
  state.consecutiveCorrect = 0;

  state.currentNumber = null;
  state.previousNumber = null;
  state.correctAnswer = null;

  state.hasPair = false;
  state.answered = true;

  state.levelEndTime = Date.now() + settings.duration;

  elements.numberDisplay.textContent = "—";
  updateTimer();

  clearInterval(state.clockInterval);

  state.clockInterval = setInterval(() => {
    if (!state.running) return;

    updateTimer();

    if (Date.now() >= state.levelEndTime) {
      finishLevel();
    }
  }, 100);

  // First number is a lead-in. No answer is required.
  showFirstNumber();
}

function showFirstNumber() {
  const number = generateNumber();

  state.currentNumber = number;
  state.previousNumber = null;

  state.hasPair = false;
  state.answered = true;

  elements.numberDisplay.textContent = number;

  state.stimulusTime = Date.now();

  scheduleNextStimulus();
}

// --------------------------------------------------
// NUMBER PRESENTATION
// --------------------------------------------------

function generateNumber() {
  return Math.floor(Math.random() * 9) + 1;
}

function advanceStimulus() {
  if (!state.running) return;

  if (Date.now() >= state.levelEndTime) {
    finishLevel();
    return;
  }

  const nextNumber = generateNumber();

  state.previousNumber = state.currentNumber;
  state.currentNumber = nextNumber;

  state.correctAnswer =
    state.previousNumber + state.currentNumber;

  state.hasPair = true;
  state.answered = false;

  // Never reveal the previous number.
  elements.numberDisplay.textContent = nextNumber;

  state.stimulusTime = Date.now();

  scheduleNextStimulus();
}

// --------------------------------------------------
// ADAPTIVE STIMULUS TIMING
// --------------------------------------------------

function scheduleNextStimulus() {
  stopStimulusTimer();

  if (!state.running) return;

  const elapsed = Date.now() - state.stimulusTime;

  // The interval is measured from the appearance of
  // the current number, not from the player's response.
  const remaining = Math.max(0, state.interval - elapsed);

  state.stimulusTimeout = setTimeout(() => {
    if (!state.running) return;

    if (Date.now() >= state.levelEndTime) {
      finishLevel();
      return;
    }

    if (state.hasPair && !state.answered) {
      handleMissedAnswer();
    }

    advanceStimulus();

  }, remaining);
}

function stopStimulusTimer() {
  if (state.stimulusTimeout !== null) {
    clearTimeout(state.stimulusTimeout);
    state.stimulusTimeout = null;
  }
}

function increaseDifficulty() {
  const settings = LEVELS[state.level];

  state.interval = Math.max(
    settings.minInterval,
    state.interval * (1 - settings.speedIncrease)
  );
}

function decreaseDifficulty() {
  const settings = LEVELS[state.level];

  state.interval = Math.min(
    settings.maxInterval,
    state.interval * (1 + settings.slowdown)
  );
}

// --------------------------------------------------
// ANSWER HANDLING
// --------------------------------------------------

function handleAnswer(answer, button) {
  if (!state.running) return;
  if (!state.hasPair) return;
  if (state.answered) return;

  // Ignore answers after the level has ended.
  if (Date.now() >= state.levelEndTime) {
    finishLevel();
    return;
  }

  state.answered = true;

  if (answer === state.correctAnswer) {
    handleCorrectAnswer(button);
  } else {
    handleWrongAnswer(button);
  }
}

function handleCorrectAnswer(button) {
  state.correct++;
  state.score++;

  state.consecutiveCorrect++;

  elements.score.textContent = state.score;

  flashButton(button, "correct");

  const settings = LEVELS[state.level];

  // Level 1 adapts by 5%.
  // Level 2 adapts by 7%.
  if (state.consecutiveCorrect >= 2) {
    increaseDifficulty();
    state.consecutiveCorrect = 0;
  }

  // Recalculate the next deadline using the updated
  // interval, while keeping timing anchored to when
  // the current number first appeared.
  scheduleNextStimulus();
}

function handleWrongAnswer(button) {
  state.incorrect++;
  state.consecutiveCorrect = 0;

  decreaseDifficulty();

  flashButton(button, "incorrect");
  playErrorSound();

  scheduleNextStimulus();
}

function handleMissedAnswer() {
  if (state.answered) return;

  state.answered = true;
  state.missed++;

  state.consecutiveCorrect = 0;

  decreaseDifficulty();

  playMissedSound();
}
// --------------------------------------------------
// VISUAL FEEDBACK
// --------------------------------------------------

function flashButton(button, type) {
  if (!button) return;

  const existingTimer = state.flashTimers.get(button);

  if (existingTimer) {
    clearTimeout(existingTimer);
  }

  button.classList.remove("correct", "incorrect");

  // Force the browser to restart the feedback state.
  void button.offsetWidth;

  button.classList.add(type);

  const timer = setTimeout(() => {
    button.classList.remove("correct", "incorrect");
    state.flashTimers.delete(button);
  }, FEEDBACK_DURATION);

  state.flashTimers.set(button, timer);
}

function clearAllFlashes() {
  for (const [button, timer] of state.flashTimers) {
    clearTimeout(timer);
    button.classList.remove("correct", "incorrect");
  }

  state.flashTimers.clear();
}

// --------------------------------------------------
// ERROR SOUND
// --------------------------------------------------

function playErrorSound() {
  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!state.audioContext) {
      state.audioContext = new AudioContextClass();
    }

    const context = state.audioContext;

    if (context.state === "suspended") {
      context.resume();
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = "sawtooth";

    oscillator.frequency.setValueAtTime(
      170,
      context.currentTime
    );

    oscillator.frequency.exponentialRampToValueAtTime(
      45,
      context.currentTime + 0.18
    );

    gain.gain.setValueAtTime(
      0.0001,
      context.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
      0.16,
      context.currentTime + 0.015
    );

    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      context.currentTime + 0.2
    );

    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start();
    oscillator.stop(context.currentTime + 0.21);

  } catch (error) {
    // Audio is optional. The game continues if unavailable.
  }
}

function playMissedSound() {
  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!state.audioContext) {
      state.audioContext = new AudioContextClass();
    }

    const context = state.audioContext;

    if (context.state === "suspended") {
      context.resume();
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = 850;

    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.12,
      context.currentTime + 0.01
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      context.currentTime + 0.12
    );

    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start();
    oscillator.stop(context.currentTime + 0.13);

  } catch (error) {
    // Audio is optional.
  }
}

// --------------------------------------------------
// LEVEL TIMER
// --------------------------------------------------

function updateTimer() {
  const remaining = Math.max(
    0,
    state.levelEndTime - Date.now()
  );

  const totalSeconds = Math.ceil(remaining / 1000);

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  elements.timer.textContent =
    `${String(minutes).padStart(2, "0")}:` +
    `${String(seconds).padStart(2, "0")}`;

  elements.timer.classList.remove("urgent", "critical");

  if (totalSeconds <= 15) {
    elements.timer.classList.add("critical");
  } else if (totalSeconds <= 30) {
    elements.timer.classList.add("urgent");
  }
}

// --------------------------------------------------
// LEVEL TRANSITION
// --------------------------------------------------

function finishLevel() {
  if (!state.running) return;

  stopStimulusTimer();
  clearInterval(state.clockInterval);

  if (state.level === 1) {
    beginBreak();
  } else {
    finishGame();
  }
}

function beginBreak() {
  elements.breakOverlay.classList.remove("hidden");
  elements.breakOverlay.setAttribute("aria-hidden", "false");

  elements.breakTitle.textContent = "LEVEL 1 COMPLETE";
  elements.breakMessage.textContent = "Get ready for Level 2";
  elements.breakCountdown.textContent = BREAK_DURATION;

  let remaining = BREAK_DURATION;

  clearInterval(state.breakInterval);

  state.breakInterval = setInterval(() => {
    remaining--;

    if (remaining > 0) {
      elements.breakCountdown.textContent = remaining;
      return;
    }

    clearInterval(state.breakInterval);
    state.breakInterval = null;

    showLevelTwoCard();
  }, 1000);
}

function showLevelTwoCard() {
  if (!state.running) return;

  elements.breakTitle.textContent = "LEVEL 2";
  elements.breakMessage.textContent =
    "Faster pace. Stay focused.";

  elements.breakCountdown.textContent = "";

  state.transitionTimeout = setTimeout(() => {
    elements.breakOverlay.classList.add("hidden");
    elements.breakOverlay.setAttribute("aria-hidden", "true");

    state.transitionTimeout = null;

    startLevel(2);
  }, 1200);
}

// --------------------------------------------------
// GAME COMPLETION
// --------------------------------------------------

function finishGame() {
  state.running = false;

  stopAllTimers();

  elements.numberDisplay.textContent = "—";
  elements.timer.textContent = "00:00";

  elements.finalScore.textContent = state.score;

  elements.finalStats.textContent =
    `Correct: ${state.correct} | ` +
    `Incorrect: ${state.incorrect} | ` +
    `Missed: ${state.missed}`;

  elements.endOverlay.classList.remove("hidden");
  elements.endOverlay.setAttribute("aria-hidden", "false");

  elements.startButton.textContent = "Start";
}

// --------------------------------------------------
// CLEANUP
// --------------------------------------------------

function stopAllTimers() {
  stopStimulusTimer();

  clearInterval(state.clockInterval);
  clearInterval(state.breakInterval);

  clearTimeout(state.transitionTimeout);

  state.clockInterval = null;
  state.breakInterval = null;
  state.transitionTimeout = null;

  clearAllFlashes();
}

// --------------------------------------------------
// EVENT LISTENERS
// --------------------------------------------------

elements.startButton.addEventListener("click", () => {
  startGame();
});

elements.playAgain.addEventListener("click", () => {
  startGame();
});

elements.keypad.addEventListener("click", (event) => {
  const button = event.target.closest(".answer-key");

  if (!button) return;

  const answer = Number(button.dataset.answer);

  handleAnswer(answer, button);
});
