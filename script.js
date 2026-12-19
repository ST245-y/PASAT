
const LEVEL_DURATION = 120;
const BREAK_DURATION = 10;

const LEVEL_INTERVALS = {
    1: 4500,
    2: 3000
};

let currentLevel = 1;
let timeRemaining = LEVEL_DURATION;
let score = 0;

let currentNumber = null;
let correctAnswer = null;

let gameTimer = null;
let numberTimer = null;
let breakTimer = null;

let answered = true;
let gameRunning = false;

const startScreen = document.getElementById("start-screen");
const gameScreen = document.getElementById("game-screen");
const breakScreen = document.getElementById("break-screen");
const endScreen = document.getElementById("end-screen");

const numberDisplay = document.getElementById("number-display");
const answerInput = document.getElementById("answer-input");
const feedback = document.getElementById("feedback");

const levelDisplay = document.getElementById("level");
const scoreDisplay = document.getElementById("score");
const timerDisplay = document.getElementById("timer");

// SCREEN MANAGEMENT

function showScreen(screen) {
    document.querySelectorAll(".screen").forEach(element => {
        element.classList.remove("active");
    });

    screen.classList.add("active");
}

// RANDOM NUMBER

function generateNumber() {
    return Math.floor(Math.random() * 9) + 1;
}

// GAME START

function startGame() {
    clearAllTimers();

    currentLevel = 1;
    timeRemaining = LEVEL_DURATION;
    score = 0;

    currentNumber = null;
    correctAnswer = null;

    answered = true;
    gameRunning = true;

    scoreDisplay.textContent = score;
    levelDisplay.textContent = currentLevel;

    answerInput.value = "";
    feedback.textContent = "";

    showScreen(gameScreen);

    updateTimer();
    startLevel();
}

// START LEVEL

function startLevel() {
    currentNumber = generateNumber();

    numberDisplay.textContent = currentNumber;

    correctAnswer = null;
    answered = true;

    answerInput.value = "";
    feedback.textContent = "";

    startGameClock();
    scheduleNextNumber();
}

// NUMBER SEQUENCE

function scheduleNextNumber() {
    if (!gameRunning) return;

    numberTimer = setTimeout(() => {

        if (!gameRunning) return;

        // Previous question was missed.
        if (correctAnswer !== null && !answered) {
            markIncorrect();
        }

        const previousNumber = currentNumber;

        currentNumber = generateNumber();

        correctAnswer = previousNumber + currentNumber;

        numberDisplay.textContent = currentNumber;

        answerInput.value = "";
        feedback.textContent = "";
        feedback.className = "feedback";

        answered = false;

        scheduleNextNumber();

    }, LEVEL_INTERVALS[currentLevel]);
}

// SUBMIT ANSWER

function submitAnswer() {
    if (!gameRunning || answered || correctAnswer === null) {
        return;
    }

    if (answerInput.value === "") return;

    const userAnswer = Number(answerInput.value);

    answered = true;

    if (userAnswer === correctAnswer) {
        markCorrect();
    } else {
        markIncorrect();
    }

    answerInput.value = "";
}

// CORRECT ANSWER

function markCorrect() {
    score++;

    scoreDisplay.textContent = score;

    feedback.textContent = "CORRECT +1";
    feedback.className = "feedback correct";
}

// INCORRECT ANSWER

function markIncorrect() {
    feedback.textContent = "INCORRECT";
    feedback.className = "feedback incorrect";

    playWrongExplosion();
}

// KEYPAD

document.querySelectorAll(".key[data-number]").forEach(button => {

    button.addEventListener("click", () => {

        if (!gameRunning || answered || correctAnswer === null) {
            return;
        }

        if (answerInput.value.length < 2) {
            answerInput.value += button.dataset.number;
        }

    });

});

document.getElementById("clear-button").addEventListener("click", () => {
    if (!gameRunning || answered) return;

    answerInput.value = "";
});

document.getElementById("enter-button").addEventListener("click", submitAnswer);

// KEYBOARD SUPPORT

document.addEventListener("keydown", event => {

    if (!gameRunning || answered || correctAnswer === null) return;

    if (/^[0-9]$/.test(event.key)) {

        if (answerInput.value.length < 2) {
            answerInput.value += event.key;
        }

    } else if (event.key === "Backspace") {

        answerInput.value = answerInput.value.slice(0, -1);

    } else if (event.key === "Enter") {

        submitAnswer();

    }

});

// EXPLOSION SOUND

function playWrongExplosion() {
    try {
        const AudioContext =
            window.AudioContext || window.webkitAudioContext;

        if (!AudioContext) return;

        const audio = new AudioContext();

        const duration = 0.45;
        const sampleRate = audio.sampleRate;

        const buffer = audio.createBuffer(
            1,
            sampleRate * duration,
            sampleRate
        );

        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const fade = Math.pow(1 - i / data.length, 2);
            data[i] = (Math.random() * 2 - 1) * fade;
        }

        const noise = audio.createBufferSource();
        noise.buffer = buffer;

        const filter = audio.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 900;

        const gain = audio.createGain();

        gain.gain.setValueAtTime(0.8, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audio.currentTime + duration
        );

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(audio.destination);

        noise.start();
        noise.stop(audio.currentTime + duration);

        noise.onended = () => audio.close();

    } catch (error) {
        console.log("Audio playback unavailable.");
    }
}

// GAME CLOCK

function startGameClock() {
    clearInterval(gameTimer);

    gameTimer = setInterval(() => {

        timeRemaining--;
        updateTimer();

        if (timeRemaining <= 0) {

            clearInterval(gameTimer);
            clearTimeout(numberTimer);

            gameRunning = false;

            // Count the final unanswered question.
            if (correctAnswer !== null && !answered) {
                answered = true;
            }

            if (currentLevel === 1) {
                startBreak();
            } else {
                endGame();
            }

        }

    }, 1000);
}

// TIMER DISPLAY

function updateTimer() {
    const minutes = Math.floor(timeRemaining / 60);
    const seconds = timeRemaining % 60;

    timerDisplay.textContent =
        String(minutes).padStart(2, "0") +
        ":" +
        String(seconds).padStart(2, "0");
}

// LEVEL BREAK

function startBreak() {
    clearAllTimers();

    showScreen(breakScreen);

    document.getElementById("break-score").textContent = score;

    let remaining = BREAK_DURATION;

    updateBreakTimer(remaining);

    breakTimer = setInterval(() => {

        remaining--;

        updateBreakTimer(remaining);

        if (remaining <= 0) {

            clearInterval(breakTimer);

            currentLevel = 2;
            timeRemaining = LEVEL_DURATION;

            levelDisplay.textContent = currentLevel;

            showScreen(gameScreen);

            updateTimer();
            startLevel();

        }

    }, 1000);
}

function updateBreakTimer(seconds) {
    document.getElementById("break-timer").textContent =
        "00:" + String(seconds).padStart(2, "0");
}

// END GAME

function endGame() {
    clearAllTimers();

    gameRunning = false;

    document.getElementById("final-score").textContent = score;

    showScreen(endScreen);
}

// CLEAR TIMERS

function clearAllTimers() {
    clearInterval(gameTimer);
    clearTimeout(numberTimer);
    clearInterval(breakTimer);
}

// BUTTONS

document.getElementById("start-button")
    .addEventListener("click", startGame);

document.getElementById("restart-button")
    .addEventListener("click", startGame);
