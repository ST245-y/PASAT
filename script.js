
"use strict";

/* =========================================
   PASAT CHALLENGE
========================================= */

const CONFIG = Object.freeze({
    LEVEL_DURATION: 120,
    BREAK_DURATION: 10,
    FEEDBACK_DURATION: 450,
    CLOCK_REFRESH: 100,

    LEVELS: {
        1: {
            startInterval: 2400,
            endInterval: 1200
        },
        2: {
            startInterval: 1600,
            endInterval: 800
        }
    }
});

/* =========================================
   GAME STATE
========================================= */

const state = {
    level: 1,
    score: 0,

    currentNumber: null,
    correctAnswer: null,

    answered: true,
    running: false,
    phase: "idle",

    levelStartTime: 0,
    levelElapsed: 0,

    roundTimeout: null,
    clockInterval: null,
    breakInterval: null,

    roundId: 0,

    flashTimers: new Map(),

    audioContext: null
};

/* =========================================
   DOM ELEMENTS
========================================= */

const elements = {
    startButton: document.getElementById("start-button"),
    playAgainButton: document.getElementById("play-again"),

    numberDisplay: document.getElementById("number-display"),
    scoreDisplay: document.getElementById("score"),
    timerDisplay: document.getElementById("timer"),

    breakOverlay: document.getElementById("break-overlay"),
    endOverlay: document.getElementById("end-overlay"),

    breakCountdown: document.getElementById("break-countdown"),
    finalScore: document.getElementById("final-score")
};

const keypadButtons = [
    ...document.querySelectorAll(".answer-key")
];

/* =========================================
   VALIDATION
========================================= */

function validateElements() {
    for (const [name, element] of Object.entries(elements)) {
        if (!element) {
            throw new Error(`Missing HTML element: ${name}`);
        }
    }

    if (keypadButtons.length !== 20) {
        throw new Error("Expected exactly 20 answer buttons.");
    }

    const answers = keypadButtons.map(button =>
        Number(button.dataset.answer)
    );

    for (let i = 1; i <= 20; i++) {
        if (!answers.includes(i)) {
            throw new Error(`Missing answer button ${i}.`);
        }
    }
}

/* =========================================
   RANDOM NUMBER
========================================= */

function generateNumber() {
    return Math.floor(Math.random() * 9) + 1;
}

/* =========================================
   TIMER CLEANUP
========================================= */

function clearRoundTimeout() {
    if (state.roundTimeout !== null) {
        clearTimeout(state.roundTimeout);
        state.roundTimeout = null;
    }
}

function clearClock() {
    if (state.clockInterval !== null) {
        clearInterval(state.clockInterval);
        state.clockInterval = null;
    }
}

function clearBreak() {
    if (state.breakInterval !== null) {
        clearInterval(state.breakInterval);
        state.breakInterval = null;
    }
}

function stopAllTimers() {
    clearRoundTimeout();
    clearClock();
    clearBreak();

    state.roundId++;

    clearAllFlashes();
}

/* =========================================
   START / RESTART GAME
========================================= */

function startGame() {
    stopAllTimers();

    state.running = false;
    state.phase = "idle";

    state.level = 1;
    state.score = 0;

    state.currentNumber = null;
    state.correctAnswer = null;

    state.answered = true;

    state.levelElapsed = 0;
    state.levelStartTime = 0;

    elements.scoreDisplay.textContent = "0";
    elements.numberDisplay.textContent = "—";
    elements.timerDisplay.textContent = "02:00";

    elements.timerDisplay.classList.remove(
        "urgent",
        "critical"
    );

    elements.breakOverlay.classList.add("hidden");
    elements.endOverlay.classList.add("hidden");

    elements.breakOverlay.setAttribute("aria-hidden", "true");
    elements.endOverlay.setAttribute("aria-hidden", "true");

    clearAllFlashes();

    elements.startButton.textContent = "Restart";

    startLevel();
}

/* =========================================
   START LEVEL
========================================= */

function startLevel() {
    clearRoundTimeout();
    clearClock();

    state.phase = "playing";
    state.running = true;
    state.answered = true;

    state.levelStartTime = Date.now();
    state.levelElapsed = 0;

    const firstNumber = generateNumber();

    state.currentNumber = firstNumber;
    state.correctAnswer = firstNumber;
    state.answered = false;

    elements.numberDisplay.textContent = firstNumber;

    updateTimer();

    state.clockInterval = setInterval(
        updateClock,
        CONFIG.CLOCK_REFRESH
    );

    scheduleNextNumber();
}

/* =========================================
   ELAPSED TIME
========================================= */

function updateElapsedTime() {
    if (!state.running) return;

    state.levelElapsed = Math.max(
        0,
        (Date.now() - state.levelStartTime) / 1000
    );
}

/* =========================================
   DIFFICULTY PROGRESSION
========================================= */

function getCurrentInterval() {
    const settings = CONFIG.LEVELS[state.level];

    const progress = Math.min(
        Math.max(
            state.levelElapsed / CONFIG.LEVEL_DURATION,
            0
        ),
        1
    );

    // Smooth acceleration throughout the level.
    const easedProgress = progress * progress;

    return settings.startInterval -
        (
            settings.startInterval -
            settings.endInterval
        ) * easedProgress;
}

/* =========================================
   LEVEL STATUS
========================================= */

function checkLevelStatus() {
    if (!state.running) return false;

    updateElapsedTime();

    if (state.levelElapsed >= CONFIG.LEVEL_DURATION) {
        finishLevel();
        return false;
    }

    return true;
}

/* =========================================
   SCHEDULE NEXT NUMBER
========================================= */

function scheduleNextNumber() {
    clearRoundTimeout();

    if (!state.running) return;

    updateElapsedTime();

    const remainingMs = Math.max(
        0,
        (CONFIG.LEVEL_DURATION - state.levelElapsed) * 1000
    );

    if (remainingMs <= 0) {
        finishLevel();
        return;
    }

    const delay = Math.min(
        getCurrentInterval(),
        remainingMs
    );

    const thisRound = ++state.roundId;

    state.roundTimeout = setTimeout(() => {
        if (thisRound !== state.roundId) return;
        if (!state.running) return;

        state.roundTimeout = null;

        if (!checkLevelStatus()) return;

        // No answer before the next scheduled digit.
        if (!state.answered) {
            handleMissedAnswer();
            return;
        }

        advanceNumber();
    }, delay);
}

/* =========================================
   ADVANCE NUMBER
========================================= */

function advanceNumber() {
    if (!state.running) return;
    if (!checkLevelStatus()) return;

    clearRoundTimeout();

    state.roundId++;

    const previousNumber = state.currentNumber;
    const nextNumber = generateNumber();

    // The answer is always the sum of consecutive digits.
    state.correctAnswer = previousNumber + nextNumber;

    state.currentNumber = nextNumber;
    state.answered = false;

    // Display only the new digit.
    elements.numberDisplay.textContent = nextNumber;

    scheduleNextNumber();
}

/* =========================================
   ANSWER HANDLING
========================================= */

function handleAnswer(button) {
    if (!state.running) return;
    if (state.phase !== "playing") return;
    if (state.answered) return;

    if (!checkLevelStatus()) return;

    const selected = Number(button.dataset.answer);

    if (!Number.isInteger(selected) || selected < 1 || selected > 20) {
        return;
    }

    if (selected === state.correctAnswer) {
        handleCorrectAnswer(button);
    } else {
        handleWrongAnswer(button);
    }
}

/* =========================================
   CORRECT ANSWER
========================================= */

function handleCorrectAnswer(button) {
    if (!state.running || state.answered) return;
    if (!checkLevelStatus()) return;

    state.answered = true;

    state.score++;

    elements.scoreDisplay.textContent = state.score;

    flashButton(button, "correct");

    // Immediately advance after a correct answer.
    advanceNumber();
}

/* =========================================
   WRONG ANSWER
========================================= */

function handleWrongAnswer(button) {
    if (!state.running || state.answered) return;
    if (!checkLevelStatus()) return;

    state.answered = true;

    flashButton(button, "incorrect");

    playExplosion();

    // Immediately advance after a wrong answer.
    advanceNumber();
}

/* =========================================
   MISSED ANSWER
========================================= */

function handleMissedAnswer() {
    if (!state.running || state.answered) return;
    if (!checkLevelStatus()) return;

    state.answered = true;

    playExplosion();

    advanceNumber();
}

/* =========================================
   BUTTON FEEDBACK
========================================= */

function flashButton(button, color) {
    const existingTimer = state.flashTimers.get(button);

    if (existingTimer !== undefined) {
        clearTimeout(existingTimer);
        state.flashTimers.delete(button);
    }

    button.classList.remove("correct", "incorrect");

    void button.offsetWidth;

    button.classList.add(color);

    const timer = setTimeout(() => {
        button.classList.remove("correct", "incorrect");
        state.flashTimers.delete(button);
    }, CONFIG.FEEDBACK_DURATION);

    state.flashTimers.set(button, timer);
}

function clearAllFlashes() {
    for (const timer of state.flashTimers.values()) {
        clearTimeout(timer);
    }

    state.flashTimers.clear();

    keypadButtons.forEach(button => {
        button.classList.remove("correct", "incorrect");
    });
}

/* =========================================
   EXPLOSION SOUND
========================================= */

function playExplosion() {
    try {
        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) return;

        if (!state.audioContext) {
            state.audioContext = new AudioContextClass();
        }

        const context = state.audioContext;

        if (context.state === "closed") return;

        if (context.state === "suspended") {
            context.resume().catch(error => {
                console.error("Audio resume error:", error);
            });
        }

        const duration = 0.3;
        const sampleRate = context.sampleRate;

        const buffer = context.createBuffer(
            1,
            Math.floor(sampleRate * duration),
            sampleRate
        );

        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const fade = Math.pow(
                1 - i / data.length,
                2.5
            );

            data[i] = (Math.random() * 2 - 1) * fade;
        }

        const source = context.createBufferSource();
        source.buffer = buffer;

        const filter = context.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 750;

        const gain = context.createGain();

        gain.gain.setValueAtTime(
            0.8,
            context.currentTime
        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            context.currentTime + duration
        );

        source.connect(filter);
        filter.connect(gain);
        gain.connect(context.destination);

        source.start();

    } catch (error) {
        console.error("Explosion sound error:", error);
    }
}

/* =========================================
   CLOCK
========================================= */

function updateClock() {
    if (!state.running) return;

    updateElapsedTime();
    updateTimer();

    if (state.levelElapsed >= CONFIG.LEVEL_DURATION) {
        finishLevel();
    }
}

function updateTimer() {
    const remaining = Math.max(
        0,
        Math.ceil(CONFIG.LEVEL_DURATION - state.levelElapsed)
    );

    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;

    elements.timerDisplay.textContent =
        String(minutes).padStart(2, "0") +
        ":" +
        String(seconds).padStart(2, "0");

    elements.timerDisplay.classList.toggle(
        "urgent",
        remaining <= 30 && remaining > 10
    );

    elements.timerDisplay.classList.toggle(
        "critical",
        remaining <= 10
    );
}

/* =========================================
   FINISH LEVEL
========================================= */

function finishLevel() {
    if (!state.running) return;

    state.running = false;
    state.answered = true;
    state.phase = "transition";

    clearRoundTimeout();
    clearClock();

    state.roundId++;

    state.levelElapsed = CONFIG.LEVEL_DURATION;

    updateTimer();

    if (state.level === 1) {
        startBreak();
    } else {
        endGame();
    }
}

/* =========================================
   LEVEL BREAK
========================================= */

function startBreak() {
    clearBreak();
    clearAllFlashes();

    state.phase = "break";

    elements.breakOverlay.classList.remove("hidden");

    elements.breakOverlay.setAttribute("aria-hidden", "false");

    const breakEndTime =
        Date.now() + CONFIG.BREAK_DURATION * 1000;

    function updateBreakCountdown() {
        const remainingMs = Math.max(
            0,
            breakEndTime - Date.now()
        );

        elements.breakCountdown.textContent =
            Math.ceil(remainingMs / 1000);

        if (remainingMs <= 0) {
            clearBreak();

            elements.breakOverlay.classList.add("hidden");

            elements.breakOverlay.setAttribute(
                "aria-hidden",
                "true"
            );

            state.level = 2;

            startLevel();
        }
    }

    updateBreakCountdown();

    state.breakInterval = setInterval(
        updateBreakCountdown,
        100
    );
}

/* =========================================
   END GAME
========================================= */

function endGame() {
    if (state.phase === "ended") return;

    state.running = false;
    state.answered = true;
    state.phase = "ended";

    stopAllTimers();

    elements.finalScore.textContent = state.score;

    elements.endOverlay.classList.remove("hidden");

    elements.endOverlay.setAttribute("aria-hidden", "false");

    elements.startButton.textContent = "Start";
}

/* =========================================
   EVENT LISTENERS
========================================= */

keypadButtons.forEach(button => {
    button.addEventListener("click", () => {
        handleAnswer(button);
    });
});

elements.startButton.addEventListener(
    "click",
    startGame
);

elements.playAgainButton.addEventListener(
    "click",
    startGame
);

/* =========================================
   INITIALIZATION
========================================= */

function initializeGame() {
    validateElements();

    state.running = false;
    state.phase = "idle";

    elements.numberDisplay.textContent = "—";
    elements.scoreDisplay.textContent = "0";
    elements.timerDisplay.textContent = "02:00";

    elements.breakOverlay.classList.add("hidden");
    elements.endOverlay.classList.add("hidden");

    elements.breakOverlay.setAttribute("aria-hidden", "true");
    elements.endOverlay.setAttribute("aria-hidden", "true");

    clearAllFlashes();
}

initializeGame();
