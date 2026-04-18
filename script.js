
const API = "/tasks";

let selectedDay = null;
let selectedSlot = null;
let selectedColor = "#d2b48c";

let currentWeek = getWeek(new Date());
const notified = new Set();

/* ---------------- ISO WEEK ---------------- */
function getWeek(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    const week1 = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d - week1) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
}

/* ---------------- WEEK DAYS ---------------- */
function getWeekDays() {
    const now = new Date();

    const diff = currentWeek - getWeek(new Date());
    now.setDate(now.getDate() + diff * 7);

    const firstDay = new Date(now);
    firstDay.setDate(now.getDate() - ((now.getDay() + 6) % 7));

    const days = [];

    for (let i = 0; i < 7; i++) {
        const d = new Date(firstDay);
        d.setDate(firstDay.getDate() + i);

        days.push({
            name: ["Понедельник","Вторник","Среда","Четверг","Пятница","Суббота","Воскресенье"][i],
            date: d.getDate(),
            month: d.getMonth(),
            year: d.getFullYear()
        });
    }

    return days;
}

/* ---------------- RANGE ---------------- */
function getWeekRange() {
    const days = getWeekDays();
    const first = days[0];
    const last = days[6];

    const months = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];

    return `${first.date} – ${last.date} ${months[new Date().getMonth()]}`;
}

/* ---------------- INIT ---------------- */
function init() {
    render([]);   // 👉 СРАЗУ рисуем календарь
    loadTasks();  // потом подгружаем задачи
}

function changeWeek(step) {
    currentWeek += step;
    loadTasks();
}

/* ---------------- RENDER ---------------- */
function render(tasks) {
    const calendar = document.getElementById("calendar");
    calendar.innerHTML = "";

    const days = getWeekDays();
    const today = new Date();

    days.forEach(dayObj => {
        const div = document.createElement("div");
        div.className = "day";

        const isToday =
            today.getDate() === dayObj.date &&
            today.getMonth() === dayObj.month &&
            today.getFullYear() === dayObj.year;

        if (isToday) div.classList.add("today");

        div.innerHTML = `
            <div class="day-header">
                <div class="day-name">${dayObj.name}</div>
                <div class="day-date">${dayObj.date}</div>
            </div>
        `;

        div.ondragover = (e) => e.preventDefault();

        div.ondrop = async () => {
            const id = sessionStorage.getItem("draggedId");
            const task = tasks.find(t => t.id == id);
            if (!task) return;

            await fetch(API + "/" + id, {
                method: "PUT",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({
                    ...task,
                    day: dayObj.name
                })
            });

            sessionStorage.removeItem("draggedId");
            loadTasks();
        };

        const dayTasks = tasks
            .filter(t => t.day === dayObj.name)
            .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

        const tasksContainer = document.createElement("div");
        tasksContainer.className = "tasks-container";

        dayTasks.forEach(task => {
            const el = document.createElement("div");
            el.className = "task";
            el.style.background = task.color;

            el.draggable = true;

            el.ondragstart = () => {
                sessionStorage.setItem("draggedId", task.id);
            };

            el.innerHTML = `
                <div class="task-time">${task.time || ""}</div>
                <div class="task-title">${task.title}</div>
            `;

            el.oncontextmenu = (e) => {
                e.preventDefault();
                deleteTask(task.id);
            };

            tasksContainer.appendChild(el);
        });

        if (dayTasks.length === 0) {
            const empty = document.createElement("div");
            empty.innerText = "пусто";
            empty.style.fontSize = "12px";
            empty.style.opacity = "0.4";
            empty.style.textAlign = "center";
            empty.style.marginTop = "20px";
            tasksContainer.appendChild(empty);
        }

        const addBtn = document.createElement("div");
        addBtn.className = "add-task";
        addBtn.innerText = "+";
        addBtn.onclick = () => addTask(dayObj.name);

        div.appendChild(tasksContainer);
        div.appendChild(addBtn);

        calendar.appendChild(div);
    });

    document.getElementById("weekLabel").innerText = getWeekRange();
}

/* ---------------- LOAD ---------------- */
async function loadTasks() {
    const res = await fetch(API + "?week=" + currentWeek);
    const data = await res.json();
    render(data);
}

/* ---------------- TASKS ---------------- */
function addTask(day) {
    selectedDay = day;
    document.getElementById("taskModal").classList.remove("hidden");
    initColorPicker();
}

async function saveTask() {
    const title = document.getElementById("taskTitle").value;
    const time = document.getElementById("taskTime").value;

    if (!title) return;

    await fetch(API, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
            title,
            day: selectedDay,
            time,
            week: currentWeek,
            color: selectedColor,
        })
    });

    closeModal();
    loadTasks();
}

function closeModal() {
    document.getElementById("taskModal").classList.add("hidden");
    document.getElementById("taskTitle").value = "";
    document.getElementById("taskTime").value = "";
}

async function deleteTask(id) {
    await fetch(API + "/" + id, { method: "DELETE" });
    loadTasks();
}

/* ---------------- NOTIFICATIONS ---------------- */
Notification.requestPermission();

setInterval(async () => {
    const res = await fetch(API + "?week=" + currentWeek);
    const tasks = await res.json();

    const now = new Date();

    tasks.forEach(t => {
        if (!t.time) return;

        const [h, m] = t.time.split(":");
        const taskTime = new Date();
        taskTime.setHours(h, m, 0, 0);

        const diff = taskTime - now;

        if (diff < 600000 && diff > 0 && !notified.has(t.id)) {
            new Notification("Скоро: " + t.title);
            notified.add(t.id);
        }
    });
}, 60000);

/* ---------------- SWIPE ---------------- */
let startX = 0;

document.addEventListener("touchstart", e => {
    startX = e.touches[0].clientX;
});

document.addEventListener("touchend", e => {
    let endX = e.changedTouches[0].clientX;

    if (endX - startX > 50) changeWeek(-1);
    else if (startX - endX > 50) changeWeek(1);
});

/* ---------------- COLOR PICKER ---------------- */
function initColorPicker() {
    document.querySelectorAll(".color").forEach(el => {
        el.onclick = () => {
            document.querySelectorAll(".color").forEach(c => c.classList.remove("selected"));
            el.classList.add("selected");
            selectedColor = el.dataset.color;
        };
    });
}

/* ---------------- START ---------------- */
init();
