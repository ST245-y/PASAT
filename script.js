
const LEVEL_DURATION = 120;
const BREAK_DURATION = 10;

const LEVEL_SETTINGS = {
    1: { start: 4500, end: 2500 },
    2: { start: 3500, end: 1000 }
};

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
let feedbackTimeout = null;

const numberDisplay = document.getElementById("number-display");
const scoreDisplay = document.getElementById("score");
const timerDisplay = document.getElementById("timer");
const feedbackDisplay = document.getElementById("feedback");

const keypadButtons = document.querySelectorAll(".answer-key");

const breakOverlay = document.getElementById("break-overlay");
const endOverlay = document.getElementById("end-overlay");

// START GAME

function startGame() {
    clearAllTimers();

    level = 1;
    score = 0;

    scoreDisplay.textContent = score;

    breakOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");

    resetButtons();

    feedbackDisplay.textContent = "";
    numberDisplay.textContent = "—";

    document.getElementById("start-button").textContent = "Restart";

    startLevel();
}

// START LEVEL

function startLevel() {
    running = true;

    currentNumber = generateNumber();
    correctAnswer = null;
    answered = true;

    levelElapsed = 0;
    levelStartTime = Date.now();

    resetButtons();

    feedbackDisplay.textContent = "";

    numberDisplay.textContent = currentNumber;

    updateTimer();

    clockInterval = setInterval(updateClock, 100);

    scheduleNumber();
}

// RANDOM NUMBER

function generateNumber() {
    return Math.floor(Math.random() * 9) + 1;
}

// DYNAMIC SPEED

function getCurrentInterval() {
    const settings = LEVEL_SETTINGS[level];

    const progress = Math.min(
        levelElapsed / LEVEL_DURATION,
        1
    );

    return settings.start -
        (settings.start - settings.end) * progress;
}

// NUMBER SCHEDULING

function scheduleNumber() {
    if (!running) return;

    const interval = getCurrentInterval();

    const remaining = LEVEL_DURATION - levelElapsed;

    numberTimeout = setTimeout(() => {

        if (!running) return;

        levelElapsed = Math.min(
            (Date.now() - levelStartTime) / 1000,
            LEVEL_DURATION
        );

        if (levelElapsed >= LEVEL_DURATION) {
            finishLevel();
            return;
        }

        if (correctAnswer !== null && !answered) {
            markIncorrect(null);
        }

        const previousNumber = currentNumber;

        currentNumber = generateNumber();

        correctAnswer = previousNumber + currentNumber;

        numberDisplay.textContent = currentNumber;

        answered = false;

        feedbackDisplay.textContent = "";

        resetButtons();

        scheduleNumber();

    }, Math.min(interval, remaining * 1000));
}

// ANSWER SELECTION

keypadButtons.forEach(button => {

    button.addEventListener("click", () => {

        if (!running || answered || correctAnswer === null) {
            return;
        }

        const selectedAnswer = Number(button.dataset.answer);

        if (selectedAnswer === correctAnswer) {
            markCorrect(button);
        } else {
            markIncorrect(button);
        }

    });

});

// CORRECT ANSWER

function markCorrect(button) {
    if (answered) return;

    answered = true;

    score++;

    scoreDisplay.textContent = score;

    feedbackDisplay.textContent = "CORRECT! +1";

    button.classList.add("correct");

    numberDisplay.classList.add("correct-flash");

    clearTimeout(feedbackTimeout);

    feedbackTimeout = setTimeout(() => {
        numberDisplay.classList.remove("correct-flash");
        feedbackDisplay.textContent = "";
    }, 700);
}

// INCORRECT ANSWER

function markIncorrect(button) {
    if (answered) return;

    answered = true;

    feedbackDisplay.textContent = "INCORRECT";

    if (button) {
        button.classList.add("incorrect");
    }

    playExplosion();

    clearTimeout(feedbackTimeout);

    feedbackTimeout = setTimeout(() => {
        feedbackDisplay.textContent = "";
    }, 700);
}

// RESET BUTTON COLORS

function resetButtons() {
    keypadButtons.forEach(button => {
        button.classList.remove("correct", "incorrect");
    });
}

// EXPLOSION SOUND

let audioContext = null;

function playExplosion() {
    try {
        const AudioContextClass =
            window.AudioContext || window.webkitAudioContext;

        if (!AudioContextClass) return;

        if (!audioContext) {
            audioContext = new AudioContextClass();
        }

        if (audioContext.state === "suspended") {
            audioContext.resume();
        }

        const duration = 0.4;
        const sampleRate = audioContext.sampleRate;

        const buffer = audioContext.createBuffer(
            1,
            Math.floor(sampleRate * duration),
            sampleRate
        );

        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const fade = Math.pow(1 - i / data.length, 2.5);
            data[i] = (Math.random() * 2 - 1) * fade;
        }

        const source = audioContext.createBufferSource();
        source.buffer = buffer;

        const filter = audioContext.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 750;

        const gain = audioContext.createGain();

        gain.gain.setValueAtTime(0.9, audioContext.currentTime);

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration
        );

        source.connect(filter);
        filter.connect(gain);
        gain.connect(audioContext.destination);

        source.start();

    } catch (error) {
        console.error("Could not play explosion sound:", error);
    }
}

// CLOCK

function updateClock() {
    if (!running) return;

    levelElapsed = (Date.now() - levelStartTime) / 1000;

    updateTimer();

    if (levelElapsed >= LEVEL_DURATION) {
        finishLevel();
    }
}

// TIMER DISPLAY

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
}

// LEVEL END

function finishLevel() {
    if (!running) return;

    running = false;

    clearTimeout(numberTimeout);
    clearInterval(clockInterval);

    levelElapsed = LEVEL_DURATION;
    updateTimer();

    if (level === 2) {
        endGame();
        return;
    }

    startBreak();
}

// BREAK

function startBreak() {
    breakOverlay.classList.remove("hidden");

    let remaining = BREAK_DURATION;

    document.getElementById("break-countdown").textContent = remaining;

    breakInterval = setInterval(() => {

        remaining--;

        document.getElementById("break-countdown").textContent = remaining;

        if (remaining <= 0) {
            clearInterval(breakInterval);

            breakOverlay.classList.add("hidden");

            level = 2;

            startLevel();
        }

    }, 1000);
}

// END GAME

function endGame() {
    clearAllTimers();

    running = false;

    document.getElementById("final-score").textContent = score;

    endOverlay.classList.remove("hidden");

    document.getElementById("start-button").textContent = "Start";
}

// CLEAR TIMERS

function clearAllTimers() {
    clearTimeout(numberTimeout);
    clearInterval(clockInterval);
    clearInterval(breakInterval);
    clearTimeout(feedbackTimeout);
}

// BUTTON EVENTS

document.getElementById("start-button")
    .addEventListener("click", startGame);

document.getElementById("play-again")
    .addEventListener("click", startGame);
