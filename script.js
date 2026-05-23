let subjectCount = 0, activityCount = 0, timerInterval, secondsLeft = 1800; // 30 mins
const colorPalette = ['#4361ee', '#f72585', '#7209b7', '#4cc9f0', '#ff9f43', '#1dd1a1', '#560bad'];
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyFPUlEegG3PwBHY8TQfrMNX_rZosYlo212UG7XTGtyNxqIWywSirksSaRXdr9sONXZ/exec";

/** --- AUTO-RECOGNITION ENGINE --- **/
async function checkExistingUser() {
    const studentID = document.getElementById("studentID").value.trim();
    if (studentID.length < 3) return; 
    try {
        const response = await fetch(`${SCRIPT_URL}?studentID=${encodeURIComponent(studentID)}`);
        const cloudData = await response.json();
        if (cloudData && !cloudData.error) {
            localStorage.setItem(`timetable_${studentID}`, JSON.stringify(cloudData));
            localStorage.setItem("lastActiveStudent", studentID);
            const status = document.getElementById("idStatus");
            if(status) {
                status.style.display = "block";
                status.innerHTML = `<i class="fas fa-check-circle"></i> Profile Found! Opening your Strategy...`;
                status.className = "small mt-1 text-success fw-bold";
            }
            setTimeout(() => { window.location.href = "timetable.html"; }, 1000);
        }
    } catch (e) { console.log("New user session."); }
}

async function loadPreviousData() {
    const studentID = document.getElementById("studentID").value.trim();
    if (!studentID || studentID === "Guest") return;
    try {
        const response = await fetch(`${SCRIPT_URL}?studentID=${encodeURIComponent(studentID)}`);
        const result = await response.json();
        if (result && !result.error) {
            if (confirm(`Welcome back! Load your saved timetable?`)) {
                localStorage.setItem(`timetable_${studentID}`, JSON.stringify(result));
                localStorage.setItem("lastActiveStudent", studentID);
                window.location.href = "timetable.html";
            }
        }
    } catch (e) { console.log("New student or offline."); }
}

/** --- INPUT UI ENGINE --- **/
function addSubject() {
    subjectCount++;
    const id = `subject-card-${subjectCount}`;
    const div = document.createElement("div");
    div.id = id;
    div.className = "subject-card p-3 mb-3 glass-card border-start border-4 animate-in";
    div.style.borderColor = colorPalette[subjectCount % colorPalette.length];
    
    div.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="badge bg-light text-dark">Subject #${subjectCount}</span>
            <button class="btn btn-outline-danger btn-xs border-0" onclick="document.getElementById('${id}').remove()"><i class="fas fa-times"></i></button>
        </div>
        <div class="row g-2">
            <div class="col-md-5"><input type="text" class="form-control custom-input sub-name" placeholder="Subject Name"></div>
            <div class="col-md-2"><input type="number" class="form-control custom-input sub-prio" placeholder="Prio"></div>
            <div class="col-md-3"><input type="date" class="form-control custom-input sub-dead"></div>
            <div class="col-md-2">
                <select class="form-select custom-input sub-intensity"><option value="1">1x</option><option value="2">2x</option></select>
            </div>
            <div class="col-12 mt-2">
                <textarea class="form-control custom-input sub-syll" rows="1" placeholder="Type topics separated by commas"></textarea>
            </div>
        </div>`;
    document.getElementById("subjectList").appendChild(div);
}

function addActivity() {
    activityCount++;
    const id = `activity-${activityCount}`; 
    const div = document.createElement("div");
    div.id = id;
    div.className = "input-group mb-2 shadow-sm animate-in";
    div.innerHTML = `
        <span class="input-group-text bg-white"><i class="fas fa-clock text-info"></i></span>
        <input type="text" class="form-control custom-input act-name" placeholder="Activity (e.g. Gym)">
        <input type="time" class="form-control custom-input act-time">
        <button class="btn btn-outline-secondary" onclick="document.getElementById('${id}').remove()"><i class="fas fa-trash"></i></button>`;
    document.getElementById("activityList").appendChild(div);
}

/** --- CORE STRATEGY ENGINE (MERGE LOGIC) --- **/
async function generateTimetable() {
    const sid = document.getElementById("studentID").value.trim() || "Guest";
    
    let existingData = JSON.parse(localStorage.getItem(`timetable_${sid}`)) || {
        studentID: sid, subjects: [], activities: [], off: [], completedTopics: []
    };

    const data = { 
        studentID: sid, 
        start: document.getElementById("startTime").value, 
        end: document.getElementById("endTime").value, 
        lunch: document.getElementById("lunchTime").value, 
        subjects: existingData.subjects, // keep for backward compatibility
        topics: existingData.topics || [], 
        activities: [], 
        off: existingData.off || [], 
        completedTopics: existingData.completedTopics 
    };

    document.querySelectorAll('.subject-card').forEach((card, i) => {
        const name = card.querySelector('.sub-name').value;
        if (name) {
            const newTopics = card.querySelector('.sub-syll').value.split(',').map(t => t.trim()).filter(t => t !== "");
            const deadline = card.querySelector('.sub-dead').value;
            const intensity = parseInt(card.querySelector('.sub-intensity').value) || 1;
            const color = colorPalette[(data.topics.length) % colorPalette.length];
            
            newTopics.forEach(topic => {
                const topicKey = `${name}-${topic}`;
                if (!data.topics.some(t => t.key === topicKey)) {
                    data.topics.push({
                        subject: name,
                        topic: topic,
                        deadline: deadline,
                        intensity: intensity,
                        color: color,
                        key: topicKey
                    });
                }
            });
        }
    });

    document.querySelectorAll('[id^="activity-"]').forEach(g => {
        const n = g.querySelector('.act-name').value, t = g.querySelector('.act-time').value;
        if (n && t) data.activities.push({ name: n, time: t });
    });

    ["Sat", "Sun"].forEach(day => { 
        if(document.getElementById(`leave${day}`).checked && !data.off.includes(day === "Sat" ? "Saturday" : "Sunday")) {
            data.off.push(day === "Sat" ? "Saturday" : "Sunday");
        } 
    });

    localStorage.setItem(`timetable_${sid}`, JSON.stringify(data));
    localStorage.setItem("lastActiveStudent", sid);
    await fetch(SCRIPT_URL, { method: 'POST', mode: 'no-cors', body: JSON.stringify(data) });
    
    // If not generated from PDF, mark as manual
    if (!localStorage.getItem("generatedFromPDF")) {
        localStorage.setItem("generatedFromPDF", "false");
    }
    
    window.location.href = "timetable.html";
}

/** --- DASHBOARD ENGINE (30-MIN, WORKLOAD TRACKER) --- **/
async function displayTimetable() {
    const sid = localStorage.getItem("lastActiveStudent") || "Guest";
    let data = JSON.parse(localStorage.getItem(`timetable_${sid}`));
    if(!data) return;

    const container = document.getElementById("timetable");
    if(!container) return;
    container.innerHTML = "";
    
    // Show AI badge if generated from PDF
    const aiBadge = document.getElementById("aiBadge");
    if (aiBadge && localStorage.getItem("generatedFromPDF") === "true") {
        aiBadge.classList.remove("d-none");
    } else if (aiBadge) {
        aiBadge.classList.add("d-none");
    }
    
    // Show AI note in motivation box
    const aiNote = document.getElementById("aiNote");
    if (aiNote && localStorage.getItem("generatedFromPDF") === "true") {
        aiNote.classList.remove("d-none");
    } else if (aiNote) {
        aiNote.classList.add("d-none");
    }
    
    // Update chart title for AI generated
    const chartTitle = document.getElementById("chartTitle");
    if (chartTitle) {
        if (localStorage.getItem("generatedFromPDF") === "true") {
            chartTitle.innerText = "AI-Optimized Subject Distribution (%)";
        } else {
            chartTitle.innerText = "Subject Weightage Analysis (%)";
        }
    } 
    
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    let dailyBuckets = { "Monday": [], "Tuesday": [], "Wednesday": [], "Thursday": [], "Friday": [], "Saturday": [], "Sunday": [] };

    // HEALTH SHIFT ALGORITHM
    (data.topics || []).forEach(topic => {
        if (topic.deadline) {
            const dateParts = topic.deadline.split("-");
            const dateObj = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
            let dayOfDeadline = dayNames[dateObj.getDay()];

            let failsafe = 0;
            while (data.off && data.off.includes(dayOfDeadline) && failsafe < 7) {
                dateObj.setDate(dateObj.getDate() + 1); 
                dayOfDeadline = dayNames[dateObj.getDay()]; 
                failsafe++; 
            }
            for (let i = 0; i < (topic.intensity || 1); i++) {
                dailyBuckets[dayOfDeadline].push({ s: topic.subject, t: topic.topic, c: topic.color, i: topic.intensity, k: topic.key });
            }
        }
    });

    const displayOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

    displayOrder.forEach(day => {
        const col = document.createElement("div"); col.className = "day-column";
        let topicsToday = dailyBuckets[day];
        
        let totalStudyHours = (topicsToday.length * 30) / 60; 
        let workloadWarning = totalStudyHours > 6 ? `<i class="fas fa-exclamation-triangle text-warning" title="Heavy Workload (${totalStudyHours} hrs)"></i>` : '';

        let html = `<div class="day-header d-flex justify-content-between align-items-center">
                        <div>
                            <h6 class="fw-bold mb-0">${day}</h6>
                            ${(!data.off || !data.off.includes(day)) ? `<small class="text-muted" style="font-size:0.65rem;">${totalStudyHours} hrs ${workloadWarning}</small>` : ''}
                        </div>
                        <button class="btn btn-outline-danger btn-sm border-0 py-0" onclick="markSick('${day}')" title="Mark as Sick/Off">
                            <i class="fas fa-medkit"></i>
                        </button>
                    </div><div class="day-content">`;
        
        if(data.off && data.off.includes(day)){ 
            html += `<div class="h-100 d-flex align-items-center justify-content-center flex-column text-muted py-5 text-center">
                        <i class="fas fa-bed mb-2 opacity-50 fa-2x"></i><p class="fw-bold mb-1 small">OFF DAY</p>
                        <button class="btn btn-link btn-sm p-0" onclick="recoverDay('${day}')">Cancel</button>
                     </div>`; 
        } else {
            let curr = data.start;
            while(timeToMin(curr) < timeToMin(data.end)){
                let next = add30(curr); 
                
                let act = data.activities.find(a => timeToMin(a.time) >= timeToMin(curr) && timeToMin(a.time) < timeToMin(next));
                let isLunch = timeToMin(data.lunch) >= timeToMin(curr) && timeToMin(data.lunch) < timeToMin(next);
                
                if(isLunch) {
                    html += `<div class="time-slot lunch">
                                <span class="slot-time">${curr} - ${next}</span>
                                <span class="slot-subject fw-bold">Lunch Break</span>
                             </div>`;
                }
                else if(act) {
                    html += `<div class="time-slot activity">
                                <span class="slot-time">${curr} - ${next}</span>
                                <span class="slot-subject fw-bold">${act.name}</span>
                             </div>`;
                }
                else if(topicsToday.length > 0) {
                    let task = topicsToday.shift();
                    const key = task.k || `${task.s}-${task.t}`;
                    const isDone = data.completedTopics && data.completedTopics.includes(key);
                    
                    html += `<div class="time-slot" style="border-left-color: ${task.c}">
                                <span class="slot-time">${curr} - ${next}</span>
                                <div class="d-flex align-items-center">
                                    <input type="checkbox" class="form-check-input me-2" ${isDone?'checked':''} onchange="toggleTopic('${task.s}','${task.t}')">
                                    <div style="${isDone?'text-decoration:line-through;opacity:0.5':''}">
                                        <span class="slot-subject" style="color:${task.c}">${task.s}</span>
                                        <span class="slot-topic">${task.t}</span>
                                        ${isDone ? '<br><small class="text-danger" style="font-size:0.6rem">Deleting in 5m...</small>' : ''}
                                    </div>
                                </div>
                             </div>`;
                }
                curr = next;
            }
        }
        col.innerHTML = html + `</div>`; container.appendChild(col);
    });

    let total = (data.topics || []).length;
    let done = data.completedTopics ? data.completedTopics.length : 0;
    let pct = total > 0 ? Math.round((done / total) * 100) : 0;
    
    if(document.getElementById("syllabusProgress")) document.getElementById("syllabusProgress").style.width = pct + "%";
    if(document.getElementById("progressText")) document.getElementById("progressText").innerText = `${pct}% Completion (${done}/${total})`;
    
    updateDeadlineUI(data);
    renderAnalytics(data);
}

/** --- AUTO-DELETE, HEALTH SYNC & AI TRIGGER --- **/
function toggleTopic(s, t) {
    const sid = localStorage.getItem("lastActiveStudent");
    let d = JSON.parse(localStorage.getItem(`timetable_${sid}`));
    const k = `${s}-${t}`;
    
    if(!d.completedTopics) d.completedTopics = [];
    
    if(!d.completedTopics.includes(k)) {
        d.completedTopics.push(k);
        fetch(SCRIPT_URL, { method: 'POST', mode: 'no-cors', body: JSON.stringify(d) });
        
        // getAITip(s); // Trigger NEW Free AI Coach

        setTimeout(() => {
            const freshData = JSON.parse(localStorage.getItem(`timetable_${sid}`));
            freshData.topics = freshData.topics.filter(topic => topic.key !== k);
            freshData.completedTopics = freshData.completedTopics.filter(key => key !== k);
            localStorage.setItem(`timetable_${sid}`, JSON.stringify(freshData));
            displayTimetable();
            fetch(SCRIPT_URL, { method: 'POST', mode: 'no-cors', body: JSON.stringify(freshData) });
        }, 300000); // 5 Minutes
    } else {
        d.completedTopics = d.completedTopics.filter(x => x !== k);
    }
    
    localStorage.setItem(`timetable_${sid}`, JSON.stringify(d));
    displayTimetable();
}

function markSick(day) {
    const sid = localStorage.getItem("lastActiveStudent");
    let d = JSON.parse(localStorage.getItem(`timetable_${sid}`));
    if(!d.off) d.off = [];
    if(!d.off.includes(day)) d.off.push(day);
    localStorage.setItem(`timetable_${sid}`, JSON.stringify(d));
    displayTimetable();
    fetch(SCRIPT_URL, { method: 'POST', mode: 'no-cors', body: JSON.stringify(d) });
}

function recoverDay(day) {
    const sid = localStorage.getItem("lastActiveStudent");
    let d = JSON.parse(localStorage.getItem(`timetable_${sid}`));
    if(!d.off) d.off = [];
    d.off = d.off.filter(x => x !== day);
    localStorage.setItem(`timetable_${sid}`, JSON.stringify(d));
    displayTimetable();
    fetch(SCRIPT_URL, { method: 'POST', mode: 'no-cors', body: JSON.stringify(d) });
}

/** --- UTILS & TIMER --- **/
function timeToMin(t) { let [h, m] = t.split(":").map(Number); return h * 60 + m; }

function add30(t) { 
    let [h, m] = t.split(":").map(Number); 
    m += 30;
    if (m >= 60) { h++; m -= 60; }
    if (h >= 24) h = 0;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`; 
}

function enableNotifications() {
    if (!("Notification" in window)) {
        alert("This browser does not support desktop notifications.");
    } else if (Notification.permission !== "denied" && Notification.permission !== "granted") {
        Notification.requestPermission().then(permission => {
            if (permission === "granted") alert("Desktop notifications enabled!");
        });
    } else if (Notification.permission === "granted") {
        alert("Desktop notifications are already enabled.");
    }
}

function toggleTimer() {
    if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission();
    }
    
    const btn = document.getElementById("startBtn");
    
    if (timerInterval) { 
        clearInterval(timerInterval); 
        timerInterval = null; 
        btn.innerText = "Resume Session"; 
    } else { 
        btn.innerText = "Pause Session"; 
        timerInterval = setInterval(() => { 
            if (secondsLeft <= 0) { 
                clearInterval(timerInterval); 
                
                if (Notification.permission === "granted") {
                    new Notification("Focus Session Complete!", {
                        body: "Great job! Take a 5-minute break before your next subject.",
                    });
                } else {
                    alert("Focus Session Complete! Take a 5-minute break."); 
                }
                resetTimer(); 
            } else { 
                secondsLeft--; 
                updateTimerDisplay(); 
            } 
        }, 1000); 
    }
}

function resetTimer() { clearInterval(timerInterval); timerInterval = null; secondsLeft = 1800; updateTimerDisplay(); if(document.getElementById("startBtn")) document.getElementById("startBtn").innerText = "Start Session"; }
function updateTimerDisplay() { const m = Math.floor(secondsLeft / 60), s = secondsLeft % 60; if(document.getElementById("timerDisplay")) document.getElementById("timerDisplay").innerText = `${m}:${s.toString().padStart(2, '0')}`; }

function renderAnalytics(d) {
    const canvas = document.getElementById('timeChart');
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    const hours = {}; let tot = 0; 
    (d.topics || []).forEach(t => { 
        hours[t.subject] = (hours[t.subject] || 0) + 1; 
        tot += 1; 
    });
    const subjectColors = {};
    (d.topics || []).forEach(t => { subjectColors[t.subject] = t.color; });
    if (window.myChart instanceof Chart) { window.myChart.destroy(); }
    window.myChart = new Chart(ctx, { type: 'doughnut', data: { labels: Object.keys(hours), datasets: [{ data: Object.values(hours), backgroundColor: Object.keys(hours).map(s => subjectColors[s]) }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } } });
}

function updateDeadlineUI(data) {
    const subName = document.getElementById("nextSubjectName");
    const countEl = document.getElementById("deadlineCountdown");
    if (!subName || !data || !data.topics || data.topics.length === 0) return;
    let valid = data.topics.filter(t => t.deadline).sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    if (valid.length > 0) {
        let nearest = valid[0];
        let diff = new Date(nearest.deadline) - new Date();
        subName.innerText = nearest.subject;
        countEl.innerText = diff > 0 ? `${Math.floor(diff / 86400000)} Days Left` : "D-DAY";
    }
}

/** --- KEYLESS AI ENGINE (Pollinations API) --- **/

// 1. Keyless AI Syllabus Extractor
async function aiExtractTopics(buttonElement) {
    const textarea = buttonElement.parentElement.querySelector('.sub-syll');
    const rawText = textarea.value.trim();
    if (!rawText) return alert("Paste some text into the box first!");

    const originalBtnHTML = buttonElement.innerHTML;
    buttonElement.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`; 

    const promptText = `Extract the core educational topics from the following text. Return ONLY a single comma-separated list of the topics. No introductions, no bullet points. Text: "${rawText}"`;

    try {
        const response = await fetch('https://text.pollinations.ai/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messages: [{ role: 'user', content: promptText }]
            })
        });
        
        if(!response.ok) throw new Error("Network response was not ok");
        const aiText = await response.text();
        
        textarea.value = aiText.trim();
    } catch (e) {
        console.error("AI Extractor Error:", e);
        alert(`Failed to parse text. Please check your internet connection.`);
    }
    buttonElement.innerHTML = originalBtnHTML;
}

// 2. Keyless AI Strategy Coach
async function getAITip(subjectName) {
    const quoteEl = document.getElementById("quoteText");
    const contextEl = document.getElementById("quoteContext");
    
    if(quoteEl) quoteEl.innerText = "Analyzing optimal strategy...";
    if(contextEl) contextEl.innerHTML = `<i class="fas fa-bolt me-1"></i> AI Coach Thinking...`;

    const promptText = `Give me a highly tactical, 2-sentence study tip for mastering ${subjectName} for an entrance exam. Keep it motivational and focused. Do not include introductory text, just the quote.`;

    try {
        const response = await fetch(`https://text.pollinations.ai/${encodeURIComponent(promptText)}`);
        if(!response.ok) throw new Error("Network issue");
        
        const aiResponse = await response.text();
        
        if(quoteEl) quoteEl.innerText = `"${aiResponse.replace(/\*/g, '').trim()}"`;
        if(contextEl) contextEl.innerHTML = `<i class="fas fa-bolt me-1"></i> AI Coach: ${subjectName}`;
        
    } catch (error) {
        console.error("AI Coach Error:", error);
        if(document.getElementById("quoteText")) document.getElementById("quoteText").innerText = "Focus on being productive instead of busy.";
        if(document.getElementById("quoteContext")) document.getElementById("quoteContext").innerHTML = `<i class="fas fa-bolt me-1"></i> Strategy Coach`;
    }
}

/** --- 3. FULL-STACK AI AUTO-PLANNER (TALKS TO PYTHON) --- **/
async function generateFromPDF(btnElement) {
    const fileInput = document.getElementById("pdfUpload");
    if (!fileInput || !fileInput.files.length) return alert("Please select a Syllabus PDF first!");

    // Ask the user when the exam is so the AI knows how to pace the schedule
    const examDate = prompt("What is the date of your Exam? (YYYY-MM-DD)");
    if (!examDate) return alert("We need an exam date to build the schedule!");

    const file = fileInput.files[0];
    
    const originalText = btnElement.innerHTML;
    btnElement.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Uploading to AI Engine...`;
    btnElement.disabled = true;

    // Pack the file and date into a secure form package
    const formData = new FormData();
    formData.append("file", file);
    formData.append("exam_date", examDate);

    try {
        // Send it to your local Python Server! (No API keys needed in the frontend anymore)
        const response = await fetch("http://127.0.0.1:8001/generate-schedule/", {
            method: "POST",
            body: formData
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || "Server failed.");

        // 1. Clear the old/default empty cards
        document.getElementById("subjectList").innerHTML = ""; 
        subjectCount = 0; 

        // 2. Loop through every topic found in the PDF
        data.schedule.forEach(item => {
            addSubject(); // This creates a brand new UI card
            
            // Find all cards and pick the most recent one
            const cards = document.querySelectorAll('.subject-card');
            const currentCard = cards[cards.length - 1];
            
            // Inject the data into the card
            currentCard.querySelector('.sub-name').value = item.subject;
            currentCard.querySelector('.sub-dead').value = item.deadline;
            currentCard.querySelector('.sub-syll').value = item.topic;
            currentCard.querySelector('.sub-intensity').value = item.intensity || 1; 
        });

        alert("AI extracted " + data.schedule.length + " study sessions from your PDF!");

    } catch (error) {
        console.error("Backend Error:", error);
        alert(`Server Error: ${error.message}\nMake sure your Python server is running in the background!`);
    }
    
    btnElement.innerHTML = originalText;
    btnElement.disabled = false;
    
    // Mark that this schedule was generated from PDF
    localStorage.setItem("generatedFromPDF", "true");
}

/** --- SIMULATION ENGINE --- **/
function simulateTimetable() {
    // Set sample student ID
    document.getElementById("studentID").value = "SIM-001";
    
    // Set sample times
    document.getElementById("startTime").value = "08:00";
    document.getElementById("endTime").value = "21:00";
    document.getElementById("lunchTime").value = "13:00";
    
    // Clear existing subjects and activities
    document.getElementById("subjectList").innerHTML = "";
    document.getElementById("activityList").innerHTML = "";
    subjectCount = 0;
    activityCount = 0;
    
    // Add sample subjects
    const sampleSubjects = [
        { name: "Mathematics", priority: 5, deadline: "2024-12-15", intensity: 2, topics: "Algebra, Calculus, Geometry, Trigonometry" },
        { name: "Physics", priority: 4, deadline: "2024-12-20", intensity: 1, topics: "Mechanics, Thermodynamics, Electromagnetism" },
        { name: "Chemistry", priority: 3, deadline: "2024-12-18", intensity: 1, topics: "Organic Chemistry, Inorganic Chemistry, Physical Chemistry" },
        { name: "Biology", priority: 4, deadline: "2024-12-22", intensity: 1, topics: "Cell Biology, Genetics, Ecology" }
    ];
    
    sampleSubjects.forEach(sub => {
        addSubject();
        const currentCard = document.getElementById(`subject-card-${subjectCount}`);
        currentCard.querySelector('.sub-name').value = sub.name;
        currentCard.querySelector('.sub-prio').value = sub.priority;
        currentCard.querySelector('.sub-dead').value = sub.deadline;
        currentCard.querySelector('.sub-intensity').value = sub.intensity;
        currentCard.querySelector('.sub-syll').value = sub.topics;
    });
    
    // Add sample activities
    const sampleActivities = [
        { name: "Gym Workout", time: "07:00" },
        { name: "Dinner", time: "19:00" }
    ];
    
    sampleActivities.forEach(act => {
        addActivity();
        const currentActivity = document.querySelector(`#activity-${activityCount} .act-name`);
        const currentTime = document.querySelector(`#activity-${activityCount} .act-time`);
        currentActivity.value = act.name;
        currentTime.value = act.time;
    });
    
    // Set holidays
    document.getElementById("leaveSat").checked = true;
    document.getElementById("leaveSun").checked = true;
    
    // Mark as manual generation
    localStorage.setItem("generatedFromPDF", "false");
    
    // Automatically generate the timetable
    setTimeout(() => {
        generateTimetable();
    }, 500); // Small delay to ensure DOM updates
}