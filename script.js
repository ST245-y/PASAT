
"use strict";

// ==========================================
// SETTINGS
// ==========================================

const LEVEL_DURATION = 120;
const BREAK_DURATION = 10;
const FEEDBACK_DURATION = 350;

const LEVEL_SETTINGS = {
    1: { start: 4500, end: 1800, curve: 1.7 },
    2: { start: 3500, end: 750, curve: 2.3 }
};

// ==========================================
// GAME STATE
// ==========================================

let level = 1;
let score = 0;

let currentNumber = null;
let correctAnswer = null;

let answered = true;
let running = false;

let levelStartTime = 0;
let levelElapsed = 0;

let numberTimeout = null;
let clockInterval = null;
let breakInterval = null;

const flashTimers = new Map();

let audioContext = null;

// ==========================================
// ELEMENTS
// ==========================================

const numberDisplay = document.getElementById("number-display");
const scoreDisplay = document.getElementById("score");
const timerDisplay = document.getElementById("timer");
const feedbackDisplay = document.getElementById("feedback");

const keypadButtons = [
    ...document.querySelectorAll(".answer-key")
];

const breakOverlay = document.getElementById("break-overlay");
const endOverlay = document.getElementById("end-overlay");

// ==========================================
// RANDOM NUMBER
// ==========================================

function generateNumber() {
    return Math.floor(Math.random() * 9) + 1;
}

// ==========================================
// START GAME
// ==========================================

function startGame() {
    stopAllTimers();

    running = false;

    level = 1;
    score = 0;

    currentNumber = null;
    correctAnswer = null;
    answered = true;

    scoreDisplay.textContent = "0";

    numberDisplay.textContent = "—";
    feedbackDisplay.textContent = "";

    breakOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");

    timerDisplay.classList.remove("urgent", "critical");

    clearAllFlashes();

    document.getElementById("start-button").textContent = "Restart";

    startLevel();
}

// ==========================================
// START LEVEL
// ==========================================

function startLevel() {
    running = true;

    levelStartTime = Date.now();
    levelElapsed = 0;

    currentNumber = generateNumber();

    // First number is entered by itself.
    correctAnswer = currentNumber;

    answered = false;

    numberDisplay.textContent = currentNumber;
    feedbackDisplay.textContent = "";

    updateTimer();

    clockInterval = setInterval(updateClock, 100);

    // Start the first response window.
    scheduleNextNumber();
}

// ==========================================
// DIFFICULTY
// ==========================================

function getCurrentInterval() {
    const settings = LEVEL_SETTINGS[level];

    const progress = Math.min(
        levelElapsed / LEVEL_DURATION,
        1
    );

    const curve = Math.pow(progress, settings.curve);

    return settings.start -
        (settings.start - settings.end) * curve;
}

// ==========================================
// UPDATE ELAPSED TIME
// ==========================================

function updateElapsedTime() {
    levelElapsed = (Date.now() - levelStartTime) / 1000;
}

// ==========================================
// ADVANCE NUMBER
// ==========================================

function advanceNumber() {
    if (!running) return;

    updateElapsedTime();

    if (levelElapsed >= LEVEL_DURATION) {
        finishLevel();
        return;
    }

    // Save the old number before replacing it.
    const previousNumber = currentNumber;

    // Generate the next number.
    const nextNumber = generateNumber();

    // The answer is always the sum of the
    // immediately previous and current numbers.
    correctAnswer = previousNumber + nextNumber;

    currentNumber = nextNumber;

    answered = false;

    // Show ONLY the new number.
    numberDisplay.textContent = currentNumber;

    feedbackDisplay.textContent = "";

    // Start a fresh response window.
    scheduleNextNumber();
}

// ==========================================
// SCHEDULE NEXT NUMBER
// ==========================================

function scheduleNextNumber() {
    clearTimeout(numberTimeout);

    if (!running) return;

    updateElapsedTime();

    const remaining =
        LEVEL_DURATION - levelElapsed;

    if (remaining <= 0) {
        finishLevel();
        return;
    }

    const interval = getCurrentInterval();

    const delay = Math.min(
        interval,
        remaining * 1000
    );

    numberTimeout = setTimeout(() => {

        if (!running) return;

        updateElapsedTime();

        if (levelElapsed >= LEVEL_DURATION) {
            finishLevel();
            return;
        }

        // If the user did not answer, count it
        // as a missed question and move forward.
        if (!answered) {
            handleMissedAnswer();
        } else {
            advanceNumber();
        }

    }, delay);
}

// ==========================================
// KEYPAD
// ==========================================

keypadButtons.forEach(button => {

    button.addEventListener("click", () => {

        if (!running || answered) return;

        const selected = Number(button.dataset.answer);

        if (selected === correctAnswer) {
            handleCorrectAnswer(button);
        } else {
            handleWrongAnswer(button);
        }

    });

});

// ==========================================
// CORRECT ANSWER
// ==========================================

function handleCorrectAnswer(button) {
    if (!running || answered) return;

    answered = true;

    score++;

    scoreDisplay.textContent = score;

    flashButton(button, "correct");
}

// ==========================================
// WRONG ANSWER
// ==========================================

function handleWrongAnswer(button) {
    if (!running || answered) return;

    answered = true;

    flashButton(button, "incorrect");

    playExplosion();

    // Immediately display the next number.
    // The next answer is based on the number
    // that was visible before this advancement.
    advanceNumber();
}

// ==========================================
// MISSED ANSWER
// ==========================================

function handleMissedAnswer() {
    if (!running || answered) return;

    answered = true;

    playExplosion();

    advanceNumber();
}

// ==========================================
// INDEPENDENT BUTTON FLASHES
// ==========================================

function flashButton(button, color) {

    // Only clear an existing flash on THIS button.
    if (flashTimers.has(button)) {
        clearTimeout(flashTimers.get(button));
    }

    button.classList.remove("correct", "incorrect");

    // Force the browser to recognize the reset
    // before applying the new feedback state.
    void button.offsetWidth;

    button.classList.add(color);

    const timeout = setTimeout(() => {

        button.classList.remove(color);

        flashTimers.delete(button);

    }, FEEDBACK_DURATION);

    flashTimers.set(button, timeout);
}

// ==========================================
// CLEAR FLASHES
// ==========================================

function clearAllFlashes() {

    flashTimers.forEach(timeout => {
        clearTimeout(timeout);
    });

    flashTimers.clear();

    keypadButtons.forEach(button => {
        button.classList.remove("correct", "incorrect");
    });

    numberDisplay.classList.remove("correct-flash");
}

// ==========================================
// EXPLOSION SOUND
// ==========================================

function playExplosion() {

    try {
        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) return;

        if (!audioContext) {
            audioContext = new AudioContextClass();
        }

        if (audioContext.state === "suspended") {
            audioContext.resume();
        }

        const duration = 0.3;
        const sampleRate = audioContext.sampleRate;

        const buffer = audioContext.createBuffer(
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

        const source = audioContext.createBufferSource();
        source.buffer = buffer;

        const filter = audioContext.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 750;

        const gain = audioContext.createGain();

        gain.gain.setValueAtTime(0.8, audioContext.currentTime);

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration
        );

        source.connect(filter);
        filter.connect(gain);
        gain.connect(audioContext.destination);

        source.start();

    } catch (error) {
        console.error("Sound error:", error);
    }
}

// ==========================================
// CLOCK
// ==========================================

function updateClock() {
    if (!running) return;

    updateElapsedTime();

    updateTimer();

    if (levelElapsed >= LEVEL_DURATION) {
        finishLevel();
    }
}

// ==========================================
// TIMER DISPLAY
// ==========================================

function updateTimer() {
    const remaining = Math.max(
        0,
        Math.ceil(LEVEL_DURATION - levelElapsed)
    );

    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;

    timerDisplay.textContent =
        String(minutes).padStart(2, "0") +
        ":" +
        String(seconds).padStart(2, "0");

    timerDisplay.classList.toggle(
        "urgent",
        remaining <= 30 && remaining > 10
    );

    timerDisplay.classList.toggle(
        "critical",
        remaining <= 10
    );
}

// ==========================================
// FINISH LEVEL
// ==========================================

function finishLevel() {
    if (!running) return;

    running = false;

    clearTimeout(numberTimeout);
    clearInterval(clockInterval);

    numberTimeout = null;
    clockInterval = null;

    levelElapsed = LEVEL_DURATION;

    updateTimer();

    timerDisplay.classList.remove("urgent", "critical");

    if (level === 1) {
        startBreak();
    } else {
        endGame();
    }
}

// ==========================================
// BREAK
// ==========================================

function startBreak() {
    clearAllFlashes();

    breakOverlay.classList.remove("hidden");

    let remaining = BREAK_DURATION;

    const countdown =
        document.getElementById("break-countdown");

    countdown.textContent = remaining;

    breakInterval = setInterval(() => {

        remaining--;

        countdown.textContent = remaining;

        if (remaining <= 0) {
            clearInterval(breakInterval);

            breakInterval = null;

            breakOverlay.classList.add("hidden");

            level = 2;

            startLevel();
        }

    }, 1000);
}

// ==========================================
// END GAME
// ==========================================

function endGame() {
    running = false;

    clearAllFlashes();

    stopAllTimers();

    document.getElementById("final-score").textContent = score;

    endOverlay.classList.remove("hidden");

    document.getElementById("start-button").textContent = "Start";
}

// ==========================================
// STOP ALL TIMERS
// ==========================================

function stopAllTimers() {
    clearTimeout(numberTimeout);
    clearInterval(clockInterval);
    clearInterval(breakInterval);

    numberTimeout = null;
    clockInterval = null;
    breakInterval = null;

    clearAllFlashes();
}

// ==========================================
// BUTTONS
// ==========================================

document.getElementById("start-button")
    .addEventListener("click", startGame);

document.getElementById("play-again")
    .addEventListener("click", startGame);
