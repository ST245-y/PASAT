
"use strict";

// ============================================
// PASAT GAME SETTINGS
// ============================================

const LEVEL_DURATION = 120;
const BREAK_DURATION = 10;
const FLASH_DURATION = 150;

const LEVEL_SETTINGS = {
    1: {
        start: 4500,
        end: 1800,
        acceleration: 1.7
    },
    2: {
        start: 3500,
        end: 750,
        acceleration: 2.3
    }
};

// ============================================
// GAME STATE
// ============================================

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
let flashTimeout = null;

let audioContext = null;

// ============================================
// HTML ELEMENTS
// ============================================

const numberDisplay =
    document.getElementById("number-display");

const scoreDisplay =
    document.getElementById("score");

const timerDisplay =
    document.getElementById("timer");

const feedbackDisplay =
    document.getElementById("feedback");

const keypadButtons =
    document.querySelectorAll(".answer-key");

const breakOverlay =
    document.getElementById("break-overlay");

const endOverlay =
    document.getElementById("end-overlay");

// ============================================
// START / RESTART
// ============================================

function startGame() {
    clearAllTimers();

    running = false;

    level = 1;
    score = 0;

    currentNumber = null;
    correctAnswer = null;

    answered = true;

    scoreDisplay.textContent = "0";

    breakOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");

    numberDisplay.textContent = "—";

    feedbackDisplay.textContent = "";

    timerDisplay.classList.remove(
        "urgent",
        "critical"
    );

    clearFlashes();

    document.getElementById(
        "start-button"
    ).textContent = "Restart";

    startLevel();
}

// ============================================
// START A LEVEL
// ============================================

function startLevel() {
    running = true;

    levelElapsed = 0;

    levelStartTime = Date.now();

    clearFlashes();

    feedbackDisplay.textContent = "";

    // First number is its own answer.
    currentNumber = generateNumber();

    correctAnswer = currentNumber;

    answered = false;

    numberDisplay.textContent = currentNumber;

    updateTimer();

    clockInterval = setInterval(
        updateClock,
        50
    );

    scheduleNextNumber();
}

// ============================================
// RANDOM NUMBER
// ============================================

function generateNumber() {
    return Math.floor(Math.random() * 9) + 1;
}

// ============================================
// DIFFICULTY PROGRESSION
// ============================================

function getCurrentInterval() {
    const settings = LEVEL_SETTINGS[level];

    const progress = Math.min(
        levelElapsed / LEVEL_DURATION,
        1
    );

    const acceleratedProgress = Math.pow(
        progress,
        settings.acceleration
    );

    return settings.start -
        (settings.start - settings.end) *
        acceleratedProgress;
}

// ============================================
// SHOW NEXT NUMBER
// ============================================

function advanceNumber() {
    if (!running) return;

    const previousNumber = currentNumber;

    currentNumber = generateNumber();

    // PASAT: add the previous number
    // to the newly displayed number.
    correctAnswer =
        previousNumber + currentNumber;

    answered = false;

    // Only show the new number.
    numberDisplay.textContent = currentNumber;

    scheduleNextNumber();
}

// ============================================
// SCHEDULE NEXT NUMBER
// ============================================

function scheduleNextNumber() {
    if (!running) return;

    clearTimeout(numberTimeout);

    const interval = getCurrentInterval();

    const remainingMilliseconds =
        Math.max(
            0,
            (LEVEL_DURATION - levelElapsed) * 1000
        );

    numberTimeout = setTimeout(() => {

        if (!running) return;

        updateElapsedTime();

        if (levelElapsed >= LEVEL_DURATION) {
            finishLevel();
            return;
        }

        // Missed answers count as incorrect.
        if (!answered) {
            handleMissedAnswer();
        } else {
            advanceNumber();
        }

    }, Math.min(interval, remainingMilliseconds));
}

// ============================================
// ANSWER BUTTONS
// ============================================

keypadButtons.forEach(button => {

    button.addEventListener("click", () => {

        if (!running || answered) {
            return;
        }

        const selectedAnswer =
            Number(button.dataset.answer);

        if (selectedAnswer === correctAnswer) {

            handleCorrectAnswer(button);

        } else {

            handleWrongAnswer(button);

        }

    });

});

// ============================================
// CORRECT ANSWER
// ============================================

function handleCorrectAnswer(button) {
    if (!running || answered) return;

    answered = true;

    score++;

    scoreDisplay.textContent = score;

    showButtonFlash(button, "correct");
}

// ============================================
// WRONG ANSWER
// ============================================

function handleWrongAnswer(button) {
    if (!running || answered) return;

    answered = true;

    showButtonFlash(button, "incorrect");

    playExplosion();

    // IMPORTANT:
    // Immediately show the next number.
    // Do not wait for the old interval.
    advanceNumber();
}

// ============================================
// MISSED ANSWER
// ============================================

function handleMissedAnswer() {
    if (!running || answered) return;

    answered = true;

    playExplosion();

    // Automatically move forward.
    advanceNumber();
}

// ============================================
// COLOR FEEDBACK
// ============================================

function showButtonFlash(button, colorClass) {

    // Cancel the previous flash completely.
    clearTimeout(flashTimeout);

    // Remove all old color states.
    keypadButtons.forEach(key => {
        key.classList.remove(
            "correct",
            "incorrect"
        );
    });

    // Apply the new color.
    button.classList.add(colorClass);

    // Remove it after 150 milliseconds.
    flashTimeout = setTimeout(() => {

        button.classList.remove(
            "correct",
            "incorrect"
        );

        flashTimeout = null;

    }, FLASH_DURATION);
}

// ============================================
// CLEAR ALL COLOR FEEDBACK
// ============================================

function clearFlashes() {

    clearTimeout(flashTimeout);

    flashTimeout = null;

    keypadButtons.forEach(button => {
        button.classList.remove(
            "correct",
            "incorrect"
        );
    });

    numberDisplay.classList.remove(
        "correct-flash"
    );
}

// ============================================
// EXPLOSION SOUND
// ============================================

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

        const sampleRate =
            audioContext.sampleRate;

        const buffer =
            audioContext.createBuffer(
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

            data[i] =
                (Math.random() * 2 - 1) * fade;
        }

        const source =
            audioContext.createBufferSource();

        source.buffer = buffer;

        const filter =
            audioContext.createBiquadFilter();

        filter.type = "lowpass";
        filter.frequency.value = 750;

        const gain =
            audioContext.createGain();

        gain.gain.setValueAtTime(
            0.8,
            audioContext.currentTime
        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration
        );

        source.connect(filter);
        filter.connect(gain);
        gain.connect(audioContext.destination);

        source.start();

    } catch (error) {
        console.error(
            "Explosion sound unavailable:",
            error
        );
    }
}

// ============================================
// LEVEL CLOCK
// ============================================

function updateElapsedTime() {

    levelElapsed =
        (Date.now() - levelStartTime) / 1000;

}

function updateClock() {

    if (!running) return;

    updateElapsedTime();

    updateTimer();

    if (levelElapsed >= LEVEL_DURATION) {
        finishLevel();
    }

}

// ============================================
// TIMER DISPLAY
// ============================================

function updateTimer() {

    const remaining = Math.max(
        0,
        Math.ceil(
            LEVEL_DURATION - levelElapsed
        )
    );

    const minutes =
        Math.floor(remaining / 60);

    const seconds =
        remaining % 60;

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

// ============================================
// FINISH LEVEL
// ============================================

function finishLevel() {

    if (!running) return;

    running = false;

    clearTimeout(numberTimeout);

    clearInterval(clockInterval);

    clearFlashes();

    levelElapsed = LEVEL_DURATION;

    updateTimer();

    timerDisplay.classList.remove(
        "urgent",
        "critical"
    );

    if (level === 1) {

        startBreak();

    } else {

        endGame();

    }

}

// ============================================
// TEN SECOND BREAK
// ============================================

function startBreak() {

    breakOverlay.classList.remove("hidden");

    let remaining = BREAK_DURATION;

    const countdown =
        document.getElementById(
            "break-countdown"
        );

    countdown.textContent = remaining;

    breakInterval = setInterval(() => {

        remaining--;

        countdown.textContent = remaining;

        if (remaining <= 0) {

            clearInterval(breakInterval);

            breakOverlay.classList.add("hidden");

            level = 2;

            startLevel();

        }

    }, 1000);

}

// ============================================
// END GAME
// ============================================

function endGame() {

    running = false;

    clearAllTimers();

    document.getElementById(
        "final-score"
    ).textContent = score;

    endOverlay.classList.remove("hidden");

    document.getElementById(
        "start-button"
    ).textContent = "Start";

}

// ============================================
// TIMER CLEANUP
// ============================================

function clearAllTimers() {

    clearTimeout(numberTimeout);

    clearInterval(clockInterval);

    clearInterval(breakInterval);

    clearTimeout(flashTimeout);

    numberTimeout = null;
    clockInterval = null;
    breakInterval = null;
    flashTimeout = null;

}

// ============================================
// START AND RESTART BUTTONS
// ============================================

document.getElementById("start-button")
    .addEventListener("click", startGame);

document.getElementById("play-again")
    .addEventListener("click", startGame);
