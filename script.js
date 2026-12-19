
// ===================================
// PASAT GAME SETTINGS
// ===================================

const LEVEL_DURATION = 120;
const BREAK_DURATION = 10;

const LEVEL_INTERVALS = {
    1: 4500,
    2: 3000
};

// ===================================
// GAME VARIABLES
// ===================================

let currentLevel = 1;
let timeRemaining = LEVEL_DURATION;

let previousNumber = null;
let currentNumber = null;
let correctAnswer = null;

let gameTimer = null;
let numberTimer = null;
let breakTimer = null;

let answered = true;
let gameRunning = false;

// ===================================
// SCREEN ELEMENTS
// ===================================

const startScreen = document.getElementById("start-screen");
const gameScreen = document.getElementById("game-screen");
const breakScreen = document.getElementById("break-screen");
const endScreen = document.getElementById("end-screen");

const numberDisplay = document.getElementById("number-display");
const answerInput = document.getElementById("answer-input");

const levelDisplay = document.getElementById("level");
const timerDisplay = document.getElementById("timer");
const breakTimerDisplay = document.getElementById("break-timer");

// ===================================
// SCREEN MANAGEMENT
// ===================================

function showScreen(screen) {
    document.querySelectorAll(".screen").forEach(element => {
        element.classList.remove("active");
    });

    screen.classList.add("active");
}

// ===================================
// RANDOM NUMBER GENERATOR
// ===================================

function generateNumber() {
    return Math.floor(Math.random() * 9) + 1;
}

// ===================================
// START GAME
// ===================================

function startGame() {
    clearAllTimers();

    currentLevel = 1;
    timeRemaining = LEVEL_DURATION;

    previousNumber = null;
    currentNumber = null;
    correctAnswer = null;

    answered = true;
    gameRunning = true;

    showScreen(gameScreen);

    levelDisplay.textContent = currentLevel;
    updateTimer();

    answerInput.value = "";

    startLevel();
}

// ===================================
// START A LEVEL
// ===================================

function startLevel() {
    gameRunning = true;

    answered = true;
    previousNumber = null;

    answerInput.value = "";

    // Display the first number.
    currentNumber = generateNumber();

    numberDisplay.textContent = currentNumber;

    // First number is only the starting number.
    correctAnswer = null;

    startGameClock();
    scheduleNextNumber();
}

// ===================================
// NUMBER SEQUENCE
// ===================================

function scheduleNextNumber() {
    if (!gameRunning) return;

    const interval = LEVEL_INTERVALS[currentLevel];

    numberTimer = setTimeout(() => {

        if (!gameRunning) return;

        // If the previous question was not answered,
        // count it as incorrect.
        if (correctAnswer !== null && !answered) {
            playWrongExplosion();
        }

        // Move the current number into memory.
        previousNumber = currentNumber;

        // Generate a new number.
        currentNumber = generateNumber();

        // The answer is the sum of the two consecutive numbers.
        correctAnswer = previousNumber + currentNumber;

        // Only show the NEW number.
        // Never display the previous number.
        numberDisplay.textContent = currentNumber;

        // Reset the answer box.
        answerInput.value = "";

        answered = false;

        scheduleNextNumber();

    }, interval);
}

// ===================================
// ANSWER CHECKING
// ===================================

function submitAnswer() {
    if (!gameRunning) return;

    if (correctAnswer === null || answered) return;

    const userAnswer = answerInput.value;

    if (userAnswer === "") return;

    if (Number(userAnswer) === correctAnswer) {

        answered = true;

    } else {

        answered = true;
        playWrongExplosion();

    }

    answerInput.value = "";
}

// ===================================
// KEYPAD CONTROLS
// ===================================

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

// ===================================
// KEYBOARD SUPPORT
// ===================================

document.addEventListener("keydown", event => {

    if (!gameRunning || correctAnswer === null || answered) return;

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

// ===================================
// EXPLOSION SOUND
// ===================================

function playWrongExplosion() {

    try {

        const AudioContext = window.AudioContext || window.webkitAudioContext;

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

        // Create noise for the explosion.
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

// ===================================
// GAME CLOCK
// ===================================

function startGameClock() {

    clearInterval(gameTimer);

    gameTimer = setInterval(() => {

        timeRemaining--;

        updateTimer();

        if (timeRemaining <= 0) {

            clearInterval(gameTimer);
            clearTimeout(numberTimer);

            gameRunning = false;

            if (currentLevel === 1) {
                startBreak();
            } else {
                endGame();
            }

        }

    }, 1000);

}

// ===================================
// TIMER DISPLAY
// ===================================

function updateTimer() {

    const minutes = Math.floor(timeRemaining / 60);
    const seconds = timeRemaining % 60;

    timerDisplay.textContent =
        String(minutes).padStart(2, "0") +
        ":" +
        String(seconds).padStart(2, "0");

}

// ===================================
// BREAK BETWEEN LEVELS
// ===================================

function startBreak() {

    clearAllTimers();

    showScreen(breakScreen);

    let breakRemaining = BREAK_DURATION;

    updateBreakTimer(breakRemaining);

    breakTimer = setInterval(() => {

        breakRemaining--;

        updateBreakTimer(breakRemaining);

        if (breakRemaining <= 0) {

            clearInterval(breakTimer);

            currentLevel = 2;
            timeRemaining = LEVEL_DURATION;

            showScreen(gameScreen);

            levelDisplay.textContent = currentLevel;

            updateTimer();

            startLevel();

        }

    }, 1000);

}

function updateBreakTimer(seconds) {

    breakTimerDisplay.textContent =
        "00:" + String(seconds).padStart(2, "0");

}

// ===================================
// END GAME
// ===================================

function endGame() {

    clearAllTimers();

    gameRunning = false;

    showScreen(endScreen);

}

// ===================================
// CLEAR ALL TIMERS
// ===================================

function clearAllTimers() {

    clearInterval(gameTimer);
    clearTimeout(numberTimer);
    clearInterval(breakTimer);

}

// ===================================
// BUTTON EVENTS
// ===================================

document.getElementById("start-button").addEventListener("click", startGame);

document.getElementById("restart-button").addEventListener("click", startGame);
