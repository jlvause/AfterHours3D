function toggleLiveConversationAssistant() {
  const btn = document.getElementById("liveListenBtn"), SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (isListeningLive) {
    isListeningLive = false; if (speechRec) try { speechRec.stop(); } catch (e) {}
    btn.textContent = "🎙️ Start Listening"; btn.classList.remove("btn-danger"); btn.classList.add("btn-gold");
    const tr = document.getElementById("liveTranscriptBox").value.trim();
    if (tr) checkTextAgainstVaultAndAgreement(tr, false).then(note => presentSessionReviewChecklist(tr, note));
    return;
  }
  if (!SpeechRecognition) return alert("Live voice recognition isn't supported in this browser—type or paste notes below and click 'Recap & Auto-Sort'!");
  if (!confirm("Mutual Consent Check: Make sure both partners agree to turn on the live conversation listener.")) return;
  speechRec = new SpeechRecognition(); speechRec.continuous = true; speechRec.interimResults = true; speechRec.lang = "en-US";
  speechRec.onresult = (event) => {
    let chunk = "";
    for (let i = event.resultIndex; i < event.results.length; i++) if (event.results[i].isFinal) chunk += event.results[i][0].transcript + " ";
    if (chunk) {
      const box = document.getElementById("liveTranscriptBox"); box.value = (box.value + " " + chunk).trim();
      if (/\b(you always|you never|shut up|stupid|whatever|don't care|sick of|stop yelling|your fault)\b/i.test(chunk) && Date.now() - lastCoachSpokenAt > 25000) {
        lastCoachSpokenAt = Date.now();
        speakAuditoryGuidance("Hey guys, we may want to stop for a moment, take a deep breath, and reset gently.");
      } else if (Date.now() - lastCoachSpokenAt > 30000 && /\b(agreed|promise|never|always|forgot|budget|chore|rule)\b/i.test(chunk)) {
        lastCoachSpokenAt = Date.now();
        checkTextAgainstVaultAndAgreement(box.value.slice(-260), true);
      }
    }
  };
  speechRec.onend = () => { if (isListeningLive) try { speechRec.start(); } catch (e) {} };
  speechRec.start(); isListeningLive = true; btn.textContent = "⏹️ Stop Listening"; btn.classList.remove("btn-gold"); btn.classList.add("btn-danger");
}

async function processTranscriptWithGemini() {
  const transcript = document.getElementById("liveTranscriptBox").value.trim(), recapBox = document.getElementById("autoNoteRecapBox"), btn = document.getElementById("processNotesBtn");
  if (!transcript) return alert("Record or paste a conversation first!");
  btn.disabled = true; btn.textContent = "Sorting..."; recapBox.style.display = "block";
  const todayIso = new Date().toISOString().slice(0, 10), apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  let result = null;
  if (apiKey) {
    try {
      const res = await fetch(getGeminiEndpoint(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Today is " + todayIso + ". Extract JSON ONLY: {\"recapBullets\":[...],\"calendar\":[{\"title\":\"...\",\"date\":\"YYYY-MM-DD\"}],\"groceries\":[...],\"todos\":[...]}\n\nTranscript:\n" + transcript }] }] })
      });
      const data = await res.json(); result = JSON.parse((data?.candidates?.[0]?.content?.parts?.[0]?.text || "").replace(/```json|```/g, "").trim());
    } catch (e) {}
  }
  if (!result) {
    const s = transcript.split(/[.!?]+/).map(x => x.trim()).filter(Boolean);
    result = {
      recapBullets: s.slice(0, 4),
      groceries: s.filter(x => /\b(milk|eggs|bread|buy|grocery|groceries|coffee|dinner|fruit)\b/i.test(x)),
      todos: s.filter(x => /\b(remind|call|schedule|clean|pay|pick up|fix|book|send)\b/i.test(x)),
      calendar: s.filter(x => /\b(friday|saturday|sunday|monday|tomorrow|date night|appointment)\b/i.test(x)).map(x => ({ title: x, date: todayIso }))
    };
  }
  let added = [];
  (result.calendar || []).forEach(ev => { appData.calendar.push({ id: Date.now() + Math.random(), title: "🎙️ " + ev.title, date: ev.date || todayIso, owner: "p1", privacy: "shared" }); added.push("📅 Calendar: " + ev.title); });
  (result.groceries || []).forEach(g => { appData.groceries.push({ id: Date.now() + Math.random(), text: g, done: false }); added.push("🛒 Grocery: " + g); });
  (result.todos || []).forEach(t => { appData.todos.push({ id: Date.now() + Math.random(), text: t, assignee: "p1", done: false }); added.push("✅ To-Do: " + t); });
  renderCalendar(); renderGroceries(); renderTodos(); saveAppData();
  recapBox.innerHTML = "<strong style='color:var(--gold);'>📋 Bulleted Recap:</strong><ul style='margin:6px 0;padding-left:18px;'>" + (result.recapBullets || []).map(b => "<li>" + escapeHtml(b) + "</li>").join("") + "</ul>" + (added.length ? "<div style='margin-top:8px;color:var(--z1);'><strong>✨ Auto-Added:</strong><br>" + added.map(escapeHtml).join("<br>") + "</div>" : "");
  btn.disabled = false; btn.textContent = "✨ Recap & Auto-Sort"; awardCoins(10, "Completed Conversation Recap!");
}

/* Hard Topics, Monthly Retro, Boundaries, Two-Truths, Location, Shared Life & Memory Box */
function addHardTopic() { const i = document.getElementById("hardTopicInput"), t = document.getElementById("hardTopicTiming").value; if (!i.value.trim()) return; appData.hardTopics.unshift({ id: Date.now(), topic: i.value.trim(), timing: t }); i.value = ""; renderHardTopics(); saveAppData(); }
function renderHardTopics() {
  document.getElementById("hardTopicList").innerHTML = appData.hardTopics.map(t =>
    '<div class="list-row"><div><strong>' + escapeHtml(t.topic) + '</strong><div style="font-size:0.74rem;color:var(--gold);">' + escapeHtml(t.timing) + '</div></div><button class="btn btn-secondary" style="padding:4px 8px;" onclick="appData.hardTopics=appData.hardTopics.filter(x=>x.id!==' + t.id + ');renderHardTopics();awardCoins(10,\'Discussed Hard Topic!\');">✅ Discussed (+10 🪙)</button></div>'
  ).join("") || '<small style="color:var(--muted);">No parked topics right now.</small>';
}
function saveMonthlyRetro() {
  const g = document.getElementById("retroGreat").value.trim(), d = document.getElementById("retroDisconnected").value.trim(), n = document.getElementById("retroNextMonth").value.trim();
  if (!g || !n) return alert("Fill in what went great and one goal for next month.");
  appData.retros.unshift({ id: Date.now(), month: new Date().toLocaleDateString([], { month: "long", year: "numeric" }), great: g, disconnected: d || "Stayed steady!", nextMonth: n });
  appData.stats.retrosDone = appData.retros.length;
  document.getElementById("retroGreat").value = ""; document.getElementById("retroDisconnected").value = ""; document.getElementById("retroNextMonth").value = "";
  renderRetros(); awardCoins(20, "Completed Monthly State of Us Retro!");
}
function renderRetros() { document.getElementById("retroHistoryList").innerHTML = appData.retros.slice(0, 3).map(r => '<div style="background:#140811;border:1px solid var(--border);border-radius:10px;padding:8px;margin-bottom:6px;font-size:0.8rem;"><strong style="color:var(--gold);">' + r.month + '</strong><div>🌟 ' + escapeHtml(r.great) + '</div><div>🎯 ' + escapeHtml(r.nextMonth) + '</div></div>').join(""); }

const BOUNDARY_IDEAS = [
  { id: "b_massage", label: "Warm candlelit oil back & shoulder massage" }, { id: "b_blindfold", label: "Blindfolded sensory touch & slow kissing" },
  { id: "b_roleplay", label: "Dressing up & acting out a hotel-strangers roleplay" }, { id: "b_shower", label: "Steamy shared shower or bubble bath night" },
  { id: "b_dance", label: "Slow dancing in the living room in pajamas" }, { id: "b_picnic", label: "Indoor floor picnic with dessert & zero phones" }
];
function setBoundaryChoice(id, val) { const w = document.getElementById("boundaryViewerSelect").value; if (!appData.boundaries[w]) appData.boundaries[w] = {}; appData.boundaries[w][id] = val; renderBoundaryMatcher(); saveAppData(); }
function renderBoundaryMatcher() {
  const sel = document.getElementById("boundaryViewerSelect");
  if (sel && sel.options.length >= 2) { sel.options[0].textContent = "Answering as " + appData.p1Name; sel.options[1].textContent = "Answering as " + appData.p2Name; }
  const w = sel ? sel.value : "p1", ans = appData.boundaries[w] || {};
  document.getElementById("boundaryChecklistBox").innerHTML = BOUNDARY_IDEAS.map(it => '<div class="list-row"><span style="font-size:0.84rem;">' + escapeHtml(it.label) + '</span><div style="display:flex;gap:4px;">' + ["yes","maybe","no"].map(c => '<button class="btn ' + (ans[it.id]===c?'btn-gold':'btn-secondary') + '" style="padding:3px 8px;font-size:0.72rem;" onclick="setBoundaryChoice(\'' + it.id + '\',\'' + c + '\')">' + c.toUpperCase() + '</button>').join("") + '</div></div>').join("");
  const matches = BOUNDARY_IDEAS.filter(it => ["yes","maybe"].includes(appData.boundaries.p1?.[it.id]) && ["yes","maybe"].includes(appData.boundaries.p2?.[it.id]));
  document.getElementById("boundaryMatchesBox").innerHTML = matches.length ? matches.map(m => '<span class="badge badge-z1">💖 ' + escapeHtml(m.label) + '</span>').join(" ") : '<em style="color:var(--muted);">Both partners mark Yes or Maybe privately to reveal mutual matches!</em>';
}

function startTwoTruthsRound() {
  const author = document.getElementById("triviaAuthorSelect").value, opts = [document.getElementById("ttOpt1").value.trim(), document.getElementById("ttOpt2").value.trim(), document.getElementById("ttOpt3").value.trim()];
  if (opts.some(x => !x)) return alert("Fill in all 3 statements.");
  appData.activeTrivia = { author, opts, lieIdx: Number(document.getElementById("ttLieIndex").value), solved: false };
  document.getElementById("ttOpt1").value = ""; document.getElementById("ttOpt2").value = ""; document.getElementById("ttOpt3").value = "";
  renderTwoTruths(); saveAppData();
}
function guessTwoTruths(idx) {
  if (!appData.activeTrivia || appData.activeTrivia.solved) return;
  if (idx === appData.activeTrivia.lieIdx) { appData.activeTrivia.solved = true; appData.stats.triviaWon = (appData.stats.triviaWon || 0) + 1; awardCoins(15, "Spotted the playful lie!"); }
  else alert("That one is actually TRUE! Guess again.");
  renderTwoTruths(); saveAppData();
}
function renderTwoTruths() {
  const sel = document.getElementById("triviaAuthorSelect");
  if (sel && sel.options.length >= 2) { sel.options[0].textContent = appData.p1Name + " writes 2 Truths & 1 Lie"; sel.options[1].textContent = appData.p2Name + " writes 2 Truths & 1 Lie"; }
  const tr = appData.activeTrivia, box = document.getElementById("twoTruthsPlayBox"); if (!tr) { box.innerHTML = ""; return; }
  box.innerHTML = '<div style="background:#140811;border:1px solid var(--gold);border-radius:10px;padding:10px;">' + tr.opts.map((s, i) => '<button class="btn ' + (tr.solved && i===tr.lieIdx?'btn-gold':'btn-secondary') + '" style="display:block;width:100%;text-align:left;margin-bottom:5px;" onclick="guessTwoTruths(' + i + ')">' + (i+1) + '. ' + escapeHtml(s) + '</button>').join("") + '</div>';
}

function getMetersBetween(lat1, lon1, lat2, lon2) {
  const R = 6371000, toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function fetchLowPowerCoords(onSuccess) {
  if (!("geolocation" in navigator)) return alert("Location services unavailable.");
  navigator.geolocation.getCurrentPosition(pos => onSuccess(pos.coords.latitude, pos.coords.longitude), err => alert("Location error: " + err.message), { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
}
function saveCurrentSpotAsPlace() {
  const label = document.getElementById("newPlaceLabel").value.trim(); if (!label) return alert("Enter a spot name first.");
  fetchLowPowerCoords((lat, lon) => {
    appData.savedPlaces = appData.savedPlaces.filter(p => p.label.toLowerCase() !== label.toLowerCase());
    appData.savedPlaces.push({ id: Date.now(), label, lat, lon });
    document.getElementById("newPlaceLabel").value = ""; renderLocationCard(); saveAppData();
    showToastBanner("📍 Saved Place: " + label, "Future check-ins within 200m detect \"" + label + "\" automatically!");
  });
}
function checkInCurrentPlace(partnerOverride) {
  const who = partnerOverride || document.getElementById("locActivePartner").value, sn = who === "p1" ? appData.p1Name : appData.p2Name;
  fetchLowPowerCoords((lat, lon) => {
    const prev = appData.partnerLocations[who]?.place || "Unknown";
    let matched = null; for (const p of appData.savedPlaces) if (getMetersBetween(lat, lon, p.lat, p.lon) <= 220) { matched = p.label; break; }
    const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    let headline = matched ? (prev !== matched ? "Arrived at " + matched : "Still at " + matched) + " (" + ts + ")" : (prev && prev !== "On the move" && prev !== "Unknown" ? "Left " + prev + " — On the move (" + ts + ")" : "Checked in on the move (" + ts + ")");
    appData.partnerLocations[who] = { place: matched || "On the move", time: ts, lat, lon };
    renderLocationCard(); saveAppData();
    pushSystemChatMessage(who, sn, "📍 Location Update: " + headline + "\nMap: https://google.com" + lat.toFixed(5) + "," + lon.toFixed(5), "Battery-saver check-in.", "checkin");
  });
}
function requestPartnerLocationPing() {
  const req = document.getElementById("locActivePartner").value, rn = req === "p1" ? appData.p1Name : appData.p2Name, target = req === "p1" ? "p2" : "p1";
  const msgObj = { sender: req, name: rn, text: "👋 Quick Location Ping: Hey! When you get a second, could you share where you're at right now? ❤️", time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), locPingTarget: target, coachNote: "On-demand location check-in!" };
  chatHistory.push(msgObj); localStorage.setItem("afterHoursChat", JSON.stringify(chatHistory));
  renderChatMessages(); triggerMessageNotification(rn, "Requested a location check-in 📍", "checkin"); sendNetPacket({ type: "CHAT", payload: msgObj }); toggleChatDrawer(true);
}
function renderLocationCard() {
  if (document.getElementById("locP1Name")) document.getElementById("locP1Name").textContent = appData.p1Name + ": ";
  if (document.getElementById("locP2Name")) document.getElementById("locP2Name").textContent = appData.p2Name + ": ";
  const s1 = appData.partnerLocations?.p1, s2 = appData.partnerLocations?.p2;
  if (document.getElementById("locP1Status") && s1) document.getElementById("locP1Status").textContent = s1.place + " • " + s1.time;
  if (document.getElementById("locP2Status") && s2) document.getElementById("locP2Status").textContent = s2.place + " • " + s2.time;
  const pills = document.getElementById("savedPlacesPills");
  if (pills) pills.innerHTML = appData.savedPlaces.map(p => '<span class="badge" style="background:#1e293b;border:1px solid #38bdf8;color:#e0f2fe;">📌 ' + escapeHtml(p.label) + ' <span style="cursor:pointer;color:#fb7185;margin-left:4px;" onclick="appData.savedPlaces=appData.savedPlaces.filter(x=>x.id!==' + p.id + ');renderLocationCard();saveAppData();">✕</span></span>').join("") || '<small style="color:var(--muted);">No saved geofence spots yet.</small>';
}

function addCalendarEvent() { const t = document.getElementById("calTitle").value.trim(), d = document.getElementById("calDate").value; if (!t || !d) return; appData.calendar.push({ id: Date.now(), title: t, date: d, owner: document.getElementById("calOwner").value, privacy: document.getElementById("calPrivacy").value }); appData.stats.calendarAdded = (appData.stats.calendarAdded || 0) + 1; document.getElementById("calTitle").value = ""; renderCalendar(); saveAppData(); }
function renderCalendar() { const v = document.getElementById("calViewerSelect").value; document.getElementById("calendarList").innerHTML = appData.calendar.filter(e => e.privacy === "shared" || e.owner === v).map(e => '<div class="list-row"><div><strong>' + escapeHtml(e.title) + '</strong> <small style="color:var(--gold);">(' + e.date + ')</small> <small>' + (e.privacy==="shared"?"🌍":"🔒") + '</small></div><button class="btn btn-danger" style="padding:3px 7px;" onclick="appData.calendar=appData.calendar.filter(x=>x.id!==' + e.id + ');renderCalendar();saveAppData();">✕</button></div>').join(""); }
function addGroceryItem() { const i = document.getElementById("groceryInput"); if (!i.value.trim()) return; appData.groceries.push({ id: Date.now(), text: i.value.trim(), done: false }); i.value = ""; renderGroceries(); saveAppData(); }
function renderGroceries() { document.getElementById("groceryList").innerHTML = appData.groceries.map(g => '<div class="list-row"><label style="cursor:pointer;text-decoration:' + (g.done?'line-through;opacity:0.5':'none') + ';"><input type="checkbox" ' + (g.done?'checked':'') + ' onchange="const x=appData.groceries.find(y=>y.id===' + g.id + ');x.done=!x.done;if(x.done)appData.stats.groceriesDone=(appData.stats.groceriesDone||0)+1;renderGroceries();saveAppData();" /> ' + escapeHtml(g.text) + '</label><button class="btn btn-danger" style="padding:3px 7px;" onclick="appData.groceries=appData.groceries.filter(y=>y.id!==' + g.id + ');renderGroceries();saveAppData();">✕</button></div>').join(""); }
function exportGroceryToWalmart() { const items = appData.groceries.filter(g => !g.done).map(g => "• " + g.text); if (!items.length) return alert("Grocery list is empty!"); if (navigator.clipboard) navigator.clipboard.writeText("🛒 Shared Grocery List:\n" + items.join("\n")).catch(() => {}); showToastBanner("📋 Grocery List Copied!", items.length + " items copied to clipboard!"); }
function addTodoItem() { const i = document.getElementById("todoInput"); if (!i.value.trim()) return; appData.todos.push({ id: Date.now(), text: i.value.trim(), assignee: document.getElementById("todoAssignee").value, done: false }); i.value = ""; renderTodos(); saveAppData(); }
function renderTodos() { document.getElementById("todoList").innerHTML = appData.todos.map(t => '<div class="list-row"><label style="cursor:pointer;text-decoration:' + (t.done?'line-through;opacity:0.5':'none') + ';"><input type="checkbox" ' + (t.done?'checked':'') + ' onchange="const x=appData.todos.find(y=>y.id===' + t.id + ');x.done=!x.done;if(x.done){appData.stats.todosDone=(appData.stats.todosDone||0)+1;awardCoins(10,\'Completed Partner To-Do!\');}renderTodos();saveAppData();" /> <strong>[' + escapeHtml(t.assignee==="p1"?appData.p1Name:appData.p2Name) + ']</strong> ' + escapeHtml(t.text) + '</label><button class="btn btn-danger" style="padding:3px 7px;" onclick="appData.todos=appData.todos.filter(y=>y.id!==' + t.id + ');renderTodos();saveAppData();">✕</button></div>').join(""); }
function addForgetMeNot() { const l = document.getElementById("fmnLabel"), v = document.getElementById("fmnValue"); if (!l.value.trim() || !v.value.trim()) return; appData.forgetMeNots.push({ id: Date.now(), label: l.value.trim(), value: v.value.trim() }); l.value = ""; v.value = ""; renderForgetMeNots(); saveAppData(); }
function renderForgetMeNots() { document.getElementById("forgetMeNotList").innerHTML = appData.forgetMeNots.map(f => '<div class="list-row"><div><strong style="color:var(--gold);">' + escapeHtml(f.label) + ':</strong> ' + escapeHtml(f.value) + '</div><button class="btn btn-danger" style="padding:3px 7px;" onclick="appData.forgetMeNots=appData.forgetMeNots.filter(y=>y.id!==' + f.id + ');renderForgetMeNots();saveAppData();">✕</button></div>').join(""); }
function addRecurringChore() { const i = document.getElementById("choreInput"); if (!i.value.trim()) return; appData.chores.push({ id: Date.now(), task: i.value.trim(), owner: document.getElementById("choreOwner").value }); i.value = ""; renderChoreBalancer(); saveAppData(); }
function renderChoreBalancer() { document.getElementById("choreBalancerList").innerHTML = appData.chores.map(c => '<div class="list-row"><div><strong>[' + escapeHtml(c.owner==="p1"?appData.p1Name:appData.p2Name) + ']</strong> ' + escapeHtml(c.task) + '</div><div style="display:flex;gap:5px;"><button class="btn btn-gold" style="padding:3px 8px;font-size:0.72rem;" onclick="appData.stats.choresThanked=(appData.stats.choresThanked||0)+1;awardCoins(5,\'Thanked partner for: ' + escapeHtml(c.task) + '\');">💛 Thank (+5 🪙)</button><button class="btn btn-secondary" style="padding:3px 8px;font-size:0.72rem;" onclick="const x=appData.chores.find(y=>y.id===' + c.id + ');x.owner=x.owner===\'p1\'?\'p2\':\'p1\';renderChoreBalancer();saveAppData();">⇄ Trade</button></div></div>').join(""); }
function addWishlistItem() { const t = document.getElementById("wishItemTitle"), l = document.getElementById("wishItemLink"); if (!t.value.trim()) return; appData.wishlist.unshift({ id: Date.now(), forWho: document.getElementById("wishForWho").value, title: t.value.trim(), link: l.value.trim(), claimedBy: null }); t.value = ""; l.value = ""; renderWishlistRadar(); saveAppData(); }
function renderWishlistRadar() {
  const vSel = document.getElementById("wishlistViewerSelect"), wSel = document.getElementById("wishForWho");
  if (vSel && vSel.options.length >= 2) { vSel.options[0].textContent = "Viewing as " + appData.p1Name; vSel.options[1].textContent = "Viewing as " + appData.p2Name; }
  if (wSel && wSel.options.length >= 2) { wSel.options[0].textContent = "For " + appData.p1Name; wSel.options[1].textContent = "For " + appData.p2Name; }
  const viewer = vSel ? vSel.value : "p1";
  document.getElementById("wishlistRadarList").innerHTML = appData.wishlist.map(it => {
    const isBuyer = viewer !== it.forWho;
    return '<div class="list-row"><div><span class="badge badge-z2">For ' + escapeHtml(it.forWho==="p1"?appData.p1Name:appData.p2Name) + '</span> <strong>' + escapeHtml(it.title) + '</strong></div><div style="display:flex;gap:5px;">' + (isBuyer ? '<button class="btn ' + (it.claimedBy?'btn-gold':'btn-secondary') + '" style="padding:3px 8px;font-size:0.72rem;" onclick="const x=appData.wishlist.find(y=>y.id===' + it.id + ');x.claimedBy=x.claimedBy?null:\'' + viewer + '\';renderWishlistRadar();saveAppData();">' + (it.claimedBy?'🎁 Claimed!':'Claim Gift') + '</button>' : '<small style="color:var(--muted);">Hidden</small>') + '<button class="btn btn-danger" style="padding:3px 7px;" onclick="appData.wishlist=appData.wishlist.filter(y=>y.id!==' + it.id + ');renderWishlistRadar();saveAppData();">✕</button></div></div>';
  }).join("");
}

function addMilestone() { const t = document.getElementById("milestoneTitle"), d = document.getElementById("milestoneDate"); if (!t.value.trim() || !d.value) return; appData.milestones.push({ id: Date.now(), title: t.value.trim(), date: d.value }); t.value = ""; renderMilestones(); saveAppData(); }
function renderMilestones() { document.getElementById("milestoneList").innerHTML = appData.milestones.map(m => '<span class="badge" style="background:#2b1525;border:1px solid var(--gold);margin-bottom:4px;">🎂 ' + escapeHtml(m.title) + ' (' + m.date + ')</span>').join(""); showRandomFlashback(); }
function showRandomFlashback() { const b = document.getElementById("flashbackSpotlightBox"); if (!appData.memories.length) { b.innerHTML = "<em>Add photos or notes below to see On This Day flashbacks here!</em>"; return; } const p = appData.memories[Math.floor(Math.random() * appData.memories.length)]; b.innerHTML = "✨ <strong>Memory Spotlight:</strong> \"" + escapeHtml(p.caption) + "\" <small>(" + p.date + ")</small>"; }
function saveMemoryItem() {
  const cap = document.getElementById("memCaption").value.trim() || "Sweet Memory", file = document.getElementById("memFileInput").files[0]; if (!file) return alert("Choose a photo or file.");
  const r = new FileReader(); r.onload = e => { appData.memories.unshift({ id: Date.now(), caption: cap, name: file.name, isImage: file.type.startsWith("image/"), dataUrl: e.target.result, date: new Date().toLocaleDateString() }); if (appData.memories.length > 25) appData.memories.pop(); appData.stats.memoriesSaved = appData.memories.length; document.getElementById("memCaption").value = ""; document.getElementById("memFileInput").value = ""; renderMemoryBox(); saveAppData(); }; r.readAsDataURL(file);
}
function renderMemoryBox() { document.getElementById("memoryGrid").innerHTML = appData.memories.map(m => '<div class="memory-tile">' + (m.isImage ? '<img src="' + m.dataUrl + '" />' : '<div style="height:130px;display:flex;align-items:center;justify-content:center;font-size:2rem;">📄</div>') + '<div style="font-weight:700;font-size:0.8rem;">' + escapeHtml(m.caption) + '</div><a href="' + m.dataUrl + '" download="' + escapeHtml(m.name) + '" class="btn btn-secondary" style="padding:3px 7px;font-size:0.7rem;text-decoration:none;">Save</a> <button class="btn btn-danger" style="padding:3px 7px;font-size:0.7rem;" onclick="appData.memories=appData.memories.filter(y=>y.id!==' + m.id + ');renderMemoryBox();saveAppData();">✕</button></div>').join(""); }
function addSoundtrackSong() { const s = document.getElementById("songTitleInput"), n = document.getElementById("songNoteInput"); if (!s.value.trim()) return; appData.soundtrack.unshift({ id: Date.now(), song: s.value.trim(), note: n.value.trim() || "Our song ❤️" }); appData.stats.songsAdded = appData.soundtrack.length; s.value = ""; n.value = ""; renderSoundtrack(); saveAppData(); }
function renderSoundtrack() { document.getElementById("soundtrackList").innerHTML = appData.soundtrack.map(s => '<div class="list-row"><div><strong>🎵 ' + escapeHtml(s.song) + '</strong><div style="font-size:0.76rem;color:var(--muted);">"' + escapeHtml(s.note) + '"</div></div><div style="display:flex;gap:5px;"><a href="https://youtube.com' + encodeURIComponent(s.song) + '" target="_blank" class="btn btn-gold" style="padding:4px 8px;font-size:0.72rem;text-decoration:none;">▶ Play</a><button class="btn btn-danger" style="padding:4px 7px;" onclick="appData.soundtrack=appData.soundtrack.filter(y=>y.id!==' + s.id + ');renderSoundtrack();saveAppData();">✕</button></div></div>').join(""); }
/* =========================================================
   8. STORE, 3D GARAGE STUDIO (25 DECALS, 18 WHEELS, ENGINES,
      14 WEATHERS, AIRCRAFT, SERVICE VEHICLES, SHIPYARD & TOKENS)
   ========================================================= */
const WEATHER_CATALOG = [
  { id: "clear", name: "🌌 Starlit Velvet Night", cost: 0, sky: 0x0d060b, fog: 0x1a0b15, particle: null, hazard: null, desc: "Clear starry night sky with all standard paths open." },
  { id: "rain", name: "🌧️ Midnight Romance Rain", cost: 0, sky: 0x0b132b, fog: 0x1c2541, particle: "rain", hazard: "puddles", desc: "Falling raindrops, puddle splashes & floods shortcuts unless you have Monster Tires, Baja Truck, Hover Skirt, or Booster!" },
  { id: "sunset", name: "🌅 Golden Hour Sunset", cost: 0, sky: 0x4a192c, fog: 0x9e2a2b, particle: null, hazard: null, desc: "Warm amber & rose sunset glow across the hills." },
  { id: "sakura", name: "🌸 Cherry Blossom Petal Rain", cost: 25, sky: 0x2d1124, fog: 0x591c3e, particle: "petal", hazard: null, desc: "Drifting pink cherry blossom petals." },
  { id: "blizzard", name: "❄️ Cozy Winter Blizzard", cost: 30, sky: 0x0f172a, fog: 0x334155, particle: "snow", hazard: "snowdrift", desc: "Swirling snow & deep snowdrifts blocking shortcuts without all-terrain clearance!" },
  { id: "aurora", name: "🌌 Northern Lights Aurora", cost: 35, sky: 0x041f1e, fog: 0x064e3b, particle: "spark", hazard: null, desc: "Emerald and teal aurora glow." },
  { id: "meteor", name: "☄️ Shooting Star Shower", cost: 35, sky: 0x050816, fog: 0x1e1b4b, particle: "spark", hazard: null, desc: "Streaking golden meteors." },
  { id: "thunder", name: "⛈️ Electric Neon Storm", cost: 40, sky: 0x090d16, fog: 0x1e293b, particle: "rain", hazard: "puddles", desc: "Heavy rain, thunder rumbles & deep puddles." },
  { id: "sandstorm", name: "🏜️ Desert Dunes Sandstorm", cost: 35, sky: 0x3b2314, fog: 0x78350f, particle: "dust", hazard: "dunes", desc: "Blowing sand dunes blocking shortcuts." },
  { id: "firefly", name: "✨ Enchanted Firefly Meadow", cost: 30, sky: 0x0a1912, fog: 0x14532d, particle: "spark", hazard: null, desc: "Warm floating fireflies." },
  { id: "cotton", name: "🍬 Pastel Cotton Candy Sky", cost: 25, sky: 0x3b1d36, fog: 0x701a75, particle: "petal", hazard: null, desc: "Dreamy lavender and pink twilight." },
  { id: "cyber", name: "🌆 Cyberpunk Neon Mist", cost: 40, sky: 0x090919, fog: 0x311042, particle: "rain", hazard: "puddles", desc: "Futuristic neon drizzle." },
  { id: "autumn", name: "🍁 Autumn Maple Breeze", cost: 25, sky: 0x2b140c, fog: 0x7c2d12, particle: "petal", hazard: null, desc: "Falling amber autumn leaves." },
  { id: "eclipse", name: "🌑 Crimson Lunar Eclipse", cost: 45, sky: 0x140508, fog: 0x450a0a, particle: "spark", hazard: null, desc: "Dramatic crimson eclipse lighting." }
];

const DECAL_CATALOG = [
  { id: "racing_stripes", name: "🏁 Twin GT Racing Stripes", cost: 0 }, { id: "flames", name: "🔥 Hot-Rod Side Flames", cost: 25 },
  { id: "hearts", name: "💕 Floating Heart Wrap", cost: 25 }, { id: "lightning", name: "⚡ Electric Lightning Bolts", cost: 30 },
  { id: "checkered", name: "🏁 Checkered Flag Finish", cost: 25 }, { id: "camo_urban", name: "🪖 Stealth Urban Camo", cost: 30 },
  { id: "carbon_weave", name: "⬛ Forged Carbon Weave", cost: 35 }, { id: "roses", name: "🌹 Midnight Rose Vines", cost: 30 },
  { id: "stars", name: "✨ Cosmic Starfield Wrap", cost: 30 }, { id: "tiger", name: "🐅 Apex Tiger Stripes", cost: 35 },
  { id: "cyber_grid", name: "🌐 Synthwave Cyber Grid", cost: 35 }, { id: "polka", name: "⚪ Retro Polka Dots", cost: 20 },
  { id: "cherry_blossom", name: "🌸 Sakura Blossom Drift", cost: 30 }, { id: "tribal", name: "🗡️ Sharp Tribal Stripes", cost: 30 },
  { id: "gold_leaf", name: "👑 24K Royal Filigree", cost: 40 }, { id: "rally_num", name: "🔢 Pro Rally #01 Badge", cost: 25 },
  { id: "leopard", name: "🐆 Wild Leopard Print", cost: 30 }, { id: "galaxy", name: "🌌 Nebula Swirl Wrap", cost: 40 },
  { id: "shark_teeth", name: "🦈 Flying Tiger Shark Mouth", cost: 35 }, { id: "wings", name: "🪽 Angel & Phoenix Wings", cost: 35 },
  { id: "diamonds", name: "💎 Luxury Diamond Argyle", cost: 30 }, { id: "zebra", name: "🦓 Monochrome Zebra Stripes", cost: 25 },
  { id: "circuit", name: "🔌 Microchip Circuit Traces", cost: 35 }, { id: "sunburst", name: "☀️ Rising Sunburst Rays", cost: 30 },
  { id: "crown_crest", name: "🏆 Championship Crest Stripe", cost: 40 }
];

function buildCarDecalTexture(bodyHexStr, trimHexStr, decalId) {
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bodyHexStr || "#fb7185"; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = trimHexStr || "#ffffff"; ctx.strokeStyle = trimHexStr || "#ffffff"; ctx.lineWidth = 8;
  if (decalId === "racing_stripes") { ctx.fillRect(92, 0, 24, 256); ctx.fillRect(140, 0, 24, 256); }
  else if (decalId === "checkered") { for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 32) if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32); }
  else if (["flames", "tribal", "shark_teeth"].includes(decalId)) { for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, i * 44); ctx.lineTo(140 + (i % 2) * 50, i * 44 + 18); ctx.lineTo(0, i * 44 + 36); ctx.fill(); } }
  else if (["hearts", "roses", "cherry_blossom"].includes(decalId)) { ctx.font = "34px sans-serif"; for (let y = 36; y < 250; y += 64) for (let x = 24; x < 240; x += 64) ctx.fillText(decalId === "hearts" ? "♥" : (decalId === "roses" ? "❀" : "✿"), x, y); }
  else if (["lightning", "circuit"].includes(decalId)) { for (let x = 32; x < 240; x += 56) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 22, 95); ctx.lineTo(x - 14, 140); ctx.lineTo(x + 18, 256); ctx.stroke(); } }
  else if (["camo_urban", "leopard", "galaxy"].includes(decalId)) { for (let i = 0; i < 24; i++) { ctx.beginPath(); ctx.arc((i * 53) % 240 + 10, (i * 97) % 240 + 10, 14 + (i % 12), 0, Math.PI * 2); ctx.fill(); } }
  else if (["carbon_weave", "cyber_grid", "diamonds"].includes(decalId)) { ctx.lineWidth = 4; for (let i = -256; i < 512; i += 28) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i + 256, 0); ctx.lineTo(i, 256); ctx.stroke(); } }
  else if (["stars", "polka"].includes(decalId)) { for (let y = 28; y < 250; y += 52) for (let x = 28; x < 250; x += 52) { ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill(); } }
  else if (["tiger", "zebra", "wings"].includes(decalId)) { for (let y = 16; y < 256; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.quadraticCurveTo(128, y + 24, 256, y); ctx.stroke(); } }
  else if (["rally_num", "crown_crest", "gold_leaf", "sunburst"].includes(decalId)) { ctx.beginPath(); ctx.arc(128, 128, 66, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = bodyHexStr || "#fb7185"; ctx.font = "bold 54px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(decalId === "rally_num" ? "01" : "★", 128, 130); }
  return new THREE.CanvasTexture(canvas);
}

const EXTRA_WHEELS_CATALOG = [
  { id: "gold", name: "🛞 24K Gold Luxury Rims", cost: 35, r: 0.19, w: 0.14, col: 0xfbbf24, em: 0x78350f },
  { id: "monster", name: "🛞 Off-Road Monster Tires", cost: 35, r: 0.26, w: 0.20, col: 0x0f172a, em: 0x334155 },
  { id: "neon", name: "🛞 Neon Rose Drift Wheels", cost: 35, r: 0.18, w: 0.13, col: 0xf43f5e, em: 0xbe185d },
  { id: "chrome_dish", name: "🛞 Mirror Chrome Deep-Dish Rims", cost: 30, r: 0.19, w: 0.15, col: 0xf8fafc, em: 0x475569 },
  { id: "crimson_sport", name: "🛞 Crimson Forged Track Wheels", cost: 30, r: 0.18, w: 0.14, col: 0xef4444, em: 0x7f1d1d },
  { id: "cyber_cyan", name: "🛞 Tron Cyan Light-Ring Wheels", cost: 35, r: 0.19, w: 0.13, col: 0x06b6d4, em: 0x22d3ee },
  { id: "emerald_vip", name: "🛞 Emerald Jewel Alloy Rims", cost: 35, r: 0.19, w: 0.14, col: 0x10b981, em: 0x065f46 },
  { id: "whitewall", name: "🛞 Vintage Classic Whitewall Tires", cost: 30, r: 0.20, w: 0.14, col: 0xfef3c7, em: 0x78350f },
  { id: "stealth_matte", name: "🛞 Matte Stealth Carbon Wheels", cost: 35, r: 0.19, w: 0.15, col: 0x09090b, em: 0x18181b },
  { id: "bronze_rally", name: "🛞 Satin Bronze Rally Wheels", cost: 30, r: 0.20, w: 0.16, col: 0xd97706, em: 0x451a03 },
  { id: "purple_royal", name: "🛞 Royal Amethyst Spinner Rims", cost: 35, r: 0.19, w: 0.14, col: 0x9333ea, em: 0x581c87 },
  { id: "lava_orange", name: "🛞 Molten Lava Glow Wheels", cost: 35, r: 0.19, w: 0.14, col: 0xf97316, em: 0xc2410c },
  { id: "ice_frost", name: "🛞 Glacial Ice Crystal Wheels", cost: 35, r: 0.19, w: 0.14, col: 0xbae6fd, em: 0x0284c7 },
  { id: "mega_mudder", name: "🛞 44-Inch Mega Mud-Bogger Tires", cost: 45, r: 0.30, w: 0.24, col: 0x1c1917, em: 0x44403c },
  { id: "lowrider_wire", name: "🛞 100-Spoke Gold Wire Lowriders", cost: 40, r: 0.16, w: 0.12, col: 0xfde047, em: 0x854d0e },
  { id: "hover_disc", name: "🛞 Anti-Gravity Hover Discs", cost: 50, r: 0.21, w: 0.08, col: 0x38bdf8, em: 0x818cf8 },
  { id: "rose_gold_vip", name: "🛞 Brushed Rose-Gold Luxury Rims", cost: 35, r: 0.19, w: 0.14, col: 0xfda4af, em: 0x9f1239 }
];

const ENGINE_CATALOG = [
  { id: "eng_turbo_v6", name: "⚙️ Twin-Turbocharged V6", cost: 40, bonus: "Adds +1 space whenever you roll 4 or higher + twin hood turbos." },
  { id: "eng_hemi_v8", name: "🔥 Forged Supercharged V8", cost: 55, bonus: "Adds +1 passive space on EVERY roll + deep V8 exhaust rumble." },
  { id: "eng_ev_hyper", name: "⚡ Dual-Motor Electric Hyper-Drive", cost: 65, bonus: "2x Love Coins on milestone pads + glowing cyan plasma coils." }
];

const CAR_POWERUPS_CATALOG = [
  { id: "overdrive", name: "🚀 Overdrive 2x Roll", cost: 35, desc: "Doubles your next dice roll (2x spaces)!" },
  { id: "vacuum", name: "🧲 Coin Vacuum Pulse", cost: 35, desc: "Collects +5 Love Coins immediately." },
  { id: "ghost", name: "👻 Ghost Phase Shield", cost: 40, desc: "Phases through weather hazards & EMP freezes for 2 turns." },
  { id: "reroll", name: "🔄 Lucky Dice Re-Roll", cost: 30, desc: "Instantly re-rolls the 3D dice." }
];

const SPECIAL_FLEET_CATALOG = [
  { id: "jet_cupid",          cat: "cosmetics", tier: "Digital", title: "✈️ Private Romance Learjet",          defaultCost: 65, cooldownDays: 0, carId: "jet_cupid",          isAircraft: true, desc: "Flies smoothly above the hills with heart-shaped cabin windows & twin jet trails!" },
  { id: "biplane_skywriter",  cat: "cosmetics", tier: "Digital", title: "🛩️ Vintage Heart-Wing Biplane",       defaultCost: 50, cooldownDays: 0, carId: "biplane_skywriter",  isAircraft: true, desc: "Classic twin-wing romance biplane that banks over the 3D hills." },
  { id: "heli_vip",           cat: "cosmetics", tier: "Digital", title: "🚁 VIP Champagne Helicopter",          defaultCost: 60, cooldownDays: 0, carId: "heli_vip",           isAircraft: true, desc: "Hovers effortlessly over all weather puddles, snowdrifts & sand dunes!" },
  { id: "firetruck_passion",  cat: "cosmetics", tier: "Digital", title: "🚒 Five-Alarm Love Fire Engine",      defaultCost: 55, cooldownDays: 0, carId: "firetruck_passion",  isService: "fire", desc: "Heavy-duty romance fire truck with roof ladder & flashing strobes!" },
  { id: "police_love_patrol", cat: "cosmetics", tier: "Digital", title: "🚓 Cupid Cruiser Police Interceptor", defaultCost: 50, cooldownDays: 0, carId: "police_love_patrol", isService: "cop",  desc: "High-speed Cupid patrol car with push-bar & flashing roof lightbar!" },
  { id: "ambulance_heartbeat",cat: "cosmetics", tier: "Digital", title: "🚑 Heartbeat Rescue Medic Van",       defaultCost: 50, cooldownDays: 0, carId: "ambulance_heartbeat",isService: "ems",  desc: "Boxy rescue unit ready to revive low mental-capacity batteries!" },
  { id: "towtruck_hooked",    cat: "cosmetics", tier: "Digital", title: "🛻 'Hooked on You' Tow Wrecker",      defaultCost: 45, cooldownDays: 0, carId: "towtruck_hooked",    isService: "tow",  desc: "Includes a built-in Grappling Tow Winch perk to pull up to your partner!" },
  { id: "icecream_sweetheart",cat: "cosmetics", tier: "Digital", title: "🍦 Sweetheart Sundae Dessert Truck",  defaultCost: 45, cooldownDays: 0, carId: "icecream_sweetheart",isService: "food", desc: "Cruises the ribbon road with a giant roof sundae & sweet chime horn!" }
];

const BASE_STORE_CATALOG = [
  { id: "v_massage", cat: "intimacy", tier: "Sweet", title: "15-Min Uninterrupted Back Massage", defaultCost: 35, cooldownDays: 3, desc: "Full 15-minute phone-free massage." },
  { id: "v_makeout", cat: "intimacy", tier: "Flirty", title: "Uninterrupted Makeout Session", defaultCost: 40, cooldownDays: 2, desc: "10+ minutes of slow kissing with zero interruptions." },
  { id: "v_lead", cat: "intimacy", tier: "Spicy", title: "Partner Takes the Lead Tonight", defaultCost: 65, cooldownDays: 5, desc: "Your partner leads tonight's romantic or sensual pace." },
  { id: "v_unlock_rp", cat: "intimacy", tier: "Spicy", title: "Unlock Deep Sensual Card", defaultCost: 50, cooldownDays: 0, digital: "unlock_deck", desc: "Adds a VIP sensory card to your deck." },
  { id: "f_dishes", cat: "favors", tier: "Sweet", title: "Skip Dish / Cleanup Duty Tonight", defaultCost: 45, cooldownDays: 7, desc: "Instant pass on tonight's dishes (7-day cooldown)." },
  { id: "f_coffee", cat: "favors", tier: "Sweet", title: "Breakfast or Coffee in Bed", defaultCost: 40, cooldownDays: 5, desc: "Morning drink or breakfast brought to you." },
  { id: "f_dinner_veto", cat: "favors", tier: "Sweet", title: "Automatic Dinner Pick / Tie-Breaker", defaultCost: 30, cooldownDays: 4, desc: "Instant tie-breaker on tonight's dinner." },
  { id: "f_shield", cat: "favors", tier: "Sweet", title: "🛡️ Zero-Guilt Streak Shield", defaultCost: 25, cooldownDays: 0, digital: "shield", desc: "Protects your weekly connection goal." },
  { id: "d_mystery20", cat: "datenight", tier: "Flirty", title: "Surprise $20 Mystery Date", defaultCost: 55, cooldownDays: 7, desc: "Partner plans a surprise treat or outing under $20." },
  { id: "d_screenfree", cat: "datenight", tier: "Sweet", title: "Screen-Free Evening Together", defaultCost: 35, cooldownDays: 3, desc: "Both phones on Do Not Disturb for the evening." },
  { id: "car_rose", cat: "cosmetics", tier: "Digital", title: "🏎️ 3D Rose-Gold Roadster (car1.glb)", defaultCost: 35, cooldownDays: 0, carId: "car_rose", desc: "Unlocks & equips 3D Rose Roadster in Path of Sparks 3D." },
  { id: "car_gold", cat: "cosmetics", tier: "Digital", title: "🚘 3D 24K Gold Coupe (car2.glb)", defaultCost: 45, cooldownDays: 0, carId: "car_gold", desc: "Unlocks & equips 3D Gold Coupe in Path of Sparks 3D." },
  ...SPECIAL_FLEET_CATALOG,
  { id: "c_midnight", cat: "cosmetics", tier: "Digital", title: "🌌 Midnight Starlight Theme", defaultCost: 40, cooldownDays: 0, digital: "theme-midnight", desc: "Deep sapphire-and-gold night theme." },
  { id: "c_emerald", cat: "cosmetics", tier: "Digital", title: "🌿 Velvet Emerald Theme", defaultCost: 40, cooldownDays: 0, digital: "theme-emerald", desc: "Lush emerald-and-gold romantic suite theme." },
  { id: "mod_spectrum", cat: "cosmetics", tier: "Digital", title: "🌈 Full Color Spectrum Two-Tone Studio", defaultCost: 60, cooldownDays: 0, carMod: "spectrum", desc: "Unlocks unlimited Body, Trim, Underglow & Booster Flame color wheels!" },
  { id: "mod_booster", cat: "cosmetics", tier: "Digital", title: "🚀 Hover Jet Booster Pack", defaultCost: 55, cooldownDays: 0, carMod: "booster", desc: "Mounts twin glowing thrusters so your car hovers above the road & crosses weather hazards!" },
  { id: "mod_underglow", cat: "cosmetics", tier: "Digital", title: "💖 Neon Ground Underglow Kit", defaultCost: 40, cooldownDays: 0, carMod: "underglow", desc: "Lights up the ribbon road underneath your car with customizable neon." },
  { id: "perf_spoiler", cat: "cosmetics", tier: "Digital", title: "🏎️ Carbon-Fiber GT Rear Spoiler", defaultCost: 35, cooldownDays: 0, perfMod: "spoiler", desc: "Mounts a sleek 3D racing wing onto your car." },
  { id: "perf_blower", cat: "cosmetics", tier: "Digital", title: "⚙️ Chrome Supercharger Hood Scoop", defaultCost: 40, cooldownDays: 0, perfMod: "blower", desc: "Mounts a 3D supercharger intake onto your hood." },
  { id: "perf_plate", cat: "cosmetics", tier: "Digital", title: "🪪 Custom 3D Vanity License Plate", defaultCost: 25, cooldownDays: 0, perfMod: "plate", desc: "Put any custom 7-letter message on the back of your 3D car." },
  { id: "perf_horn", cat: "cosmetics", tier: "Digital", title: "📯 Stadium Air-Horn Upgrade", defaultCost: 25, cooldownDays: 0, perfMod: "horn", desc: "Upgrades your 3D board horn to a multi-tone stadium blast." },
  { id: "perf_nitro", cat: "cosmetics", tier: "Digital", title: "🔥 Nitrous Roll Boost (3 Charges)", defaultCost: 45, cooldownDays: 0, perfMod: "nitro", desc: "Adds 3 Nitro charges (+2 extra spaces on any roll in 3D games)." },
  { id: "perf_table", cat: "cosmetics", tier: "Digital", title: "⬛ Carbon-Fiber 3D Arena Theme", defaultCost: 40, cooldownDays: 0, perfMod: "table", desc: "Switches the 3D tabletop terrain to sleek matte carbon-fiber." },
  { id: "acc_lights", cat: "cosmetics", tier: "Digital", title: "💡 LED Projector Headlights & Taillights", defaultCost: 25, cooldownDays: 0, extraMod: "lights", desc: "Adds glowing LED headlights and red taillights to your 3D car." },
  { id: "acc_surf", cat: "cosmetics", tier: "Digital", title: "🏄 Beach Cruiser Surfboard Rack", defaultCost: 30, cooldownDays: 0, extraMod: "surf", desc: "Mounts a custom surfboard onto your vehicle's roof." },
  { id: "acc_crown", cat: "cosmetics", tier: "Digital", title: "👑 Golden VIP Roof Crown", defaultCost: 45, cooldownDays: 0, extraMod: "crown", desc: "Mounts a 24K gold crown above your car." },
  { id: "fx_smoke", cat: "cosmetics", tier: "Digital", title: "💨 Burnout Tire Smoke Trail", defaultCost: 30, cooldownDays: 0, trailMod: "smoke", desc: "Emits drifting tire smoke puffs behind your wheels on every roll." },
  { id: "fx_hearts", cat: "cosmetics", tier: "Digital", title: "💖 Floating Heart & Star Trail", defaultCost: 35, cooldownDays: 0, trailMod: "hearts", desc: "Leaves glowing pink hearts and gold sparkles behind your car." },
  { id: "sfx_v8", cat: "cosmetics", tier: "Digital", title: "🔊 V8 Muscle Engine Sound Pack", defaultCost: 35, cooldownDays: 0, trailMod: "v8", desc: "Plays a deep V8 engine rev sound every time you roll." },
  { id: "perk_magnet", cat: "cosmetics", tier: "Digital", title: "🧲 Gold Coin Magnet Bumper", defaultCost: 50, cooldownDays: 0, trailMod: "magnet", desc: "Collects +3 bonus Love Coins every time you pass a milestone!" },
  { id: "veh_baja", cat: "cosmetics", tier: "Digital", title: "🛻 Lifted 4x4 Baja Trophy Truck", defaultCost: 55, cooldownDays: 0, bajaMod: true, desc: "High-clearance 4x4 truck that drives straight through rain puddles, snowdrifts & sand dunes!" },
  { id: "mod_hydro", cat: "cosmetics", tier: "Digital", title: "🕺 Hydraulic Lowrider & Wheelie Kit", defaultCost: 40, cooldownDays: 0, hydroMod: true, desc: "Unlocks the 🕺 Wheelie button in 3D games to pop wheelies!" },
  { id: "mod_avatars", cat: "cosmetics", tier: "Digital", title: "👩‍❤️‍👨 Driver & Passenger 3D Avatars", defaultCost: 30, cooldownDays: 0, avatarMod: true, desc: "Places both of your 3D characters inside your convertible." },
  { id: "tac_winch", cat: "cosmetics", tier: "Digital", title: "🪝 Grappling Tow Winch", defaultCost: 45, cooldownDays: 0, tacMod: "winch", desc: "Unlocks the 🪝 Winch button to pull onto your partner's tile when 3+ spaces behind!" },
  { id: "tac_emp", cat: "cosmetics", tier: "Digital", title: "❄️ EMP Freeze Ray Bumper", defaultCost: 55, cooldownDays: 0, tacMod: "emp", desc: "Unlocks the ❄️ EMP button to freeze your partner's car in ice for 1 turn!" },
  { id: "tac_shield", cat: "cosmetics", tier: "Digital", title: "🛡️ Holographic Radar Shield", defaultCost: 50, cooldownDays: 0, tacMod: "shield", desc: "Blocks EMP freezes & weather detours with a holographic dome." },
  { id: "tac_draft", cat: "cosmetics", tier: "Digital", title: "💨 Slipstream Draft Module", defaultCost: 40, cooldownDays: 0, tacMod: "draft", desc: "Automatically drafts +2 bonus spaces when landing 1–2 tiles behind your partner." },
  { id: "mod_strobe", cat: "cosmetics", tier: "Digital", title: "🚨 VIP Strobe Roof Lightbar", defaultCost: 40, cooldownDays: 0, tacMod: "strobe", desc: "Mounts flashing rose-and-cyan strobe beacons on your roof." },
  { id: "mod_bobble", cat: "cosmetics", tier: "Digital", title: "🐶 Dashboard Bobblehead Mascot", defaultCost: 25, cooldownDays: 0, tacMod: "bobble", desc: "Places a golden mascot on your dashboard." },
  { id: "mod_gps", cat: "cosmetics", tier: "Digital", title: "🧭 Holographic GPS Hood Arrow", defaultCost: 35, cooldownDays: 0, tacMod: "gps", desc: "Projects a floating golden directional arrow above your hood." },
  { id: "body_hover", cat: "cosmetics", tier: "Digital", title: "🚤 Amphibious Hovercraft Skirt", defaultCost: 65, cooldownDays: 0, tacMod: "hover", desc: "Inflatable air skirt that glides over all water puddles, snow & dunes!" },
  { id: "mod_exhaust", cat: "cosmetics", tier: "Digital", title: "🔥 Twin-Turbo Dual Exhaust Pipes", defaultCost: 35, cooldownDays: 0, tacMod: "exhaust", desc: "Chrome dual pipes that pop spark bursts whenever you roll a 6." },
  { id: "flt_racer", cat: "cosmetics", tier: "Digital", title: "🚤 Fleet: Twin-Turbine Cigarette Boat", defaultCost: 40, cooldownDays: 0, boardMod: { field: "fleetHull", val: "racer" }, desc: "Replaces your Secret Fleet 3D ships with sleek twin-turbine racing boats." },
  { id: "flt_super", cat: "cosmetics", tier: "Digital", title: "🛥️ Fleet: Tri-Deck Helipad Superyacht", defaultCost: 55, cooldownDays: 0, boardMod: { field: "fleetHull", val: "superyacht" }, desc: "Upgrades your flagship in Secret Fleet 3D to a luxury helipad superyacht." },
  { id: "flt_galleon", cat: "cosmetics", tier: "Digital", title: "🏴‍☠️ Fleet: Romantic Corsair Galleon", defaultCost: 45, cooldownDays: 0, boardMod: { field: "fleetHull", val: "galleon" }, desc: "Sails a classic rose-sailed wooden galleon on your Secret Fleet 3D ocean grid." },
  { id: "flt_sonar", cat: "cosmetics", tier: "Digital", title: "📡 Fleet: Heartbeat Sonar Radar Ping", defaultCost: 45, cooldownDays: 0, boardMod: { field: "fleetSonar", val: true }, desc: "Unlocks 🔱 Board Skill in Secret Fleet 3D to scan a 2x2 sector for hidden ships!" },
  { id: "flt_smoke", cat: "cosmetics", tier: "Digital", title: "🌫️ Fleet: Champagne Mist Smoke Screen", defaultCost: 40, cooldownDays: 0, boardMod: { field: "fleetSmoke", val: true }, desc: "Cloaks your fleet in sparkling mist so your partner's next shot misses!" },
  { id: "flt_torpedo", cat: "cosmetics", tier: "Digital", title: "💖 Fleet: Heart-Guided Torpedo Wake", defaultCost: 30, cooldownDays: 0, boardMod: { field: "fleetHeartTorpedo", val: true }, desc: "Fires glowing rose torpedoes with floating heart wakes on every shot." },
  { id: "flt_anchor", cat: "cosmetics", tier: "Digital", title: "⚓ Fleet: Brass Anchor & Gold Figurehead", defaultCost: 25, cooldownDays: 0, boardMod: { field: "fleetAnchor", val: true }, desc: "Mounts a shining 24K gold figurehead and brass anchor on your bow." },
  { id: "est_ring", cat: "cosmetics", tier: "Digital", title: "💍 Estates Token: Diamond Ring", defaultCost: 35, cooldownDays: 0, boardMod: { field: "estatesToken", val: "ring" }, desc: "Plays as a sparkling 3D Diamond Solitaire Ring in Sweetheart Estates 3D." },
  { id: "est_deed", cat: "cosmetics", tier: "Digital", title: "📜 Estates Skill: Golden VIP Deed", defaultCost: 45, cooldownDays: 0, boardMod: { field: "estatesGoldenDeed", val: true }, desc: "Unlocks 🔱 Board Skill in Estates 3D to earn +15 Sparks & +5 Love Coins!" },
  { id: "mnr_mask", cat: "cosmetics", tier: "Digital", title: "🎭 Manor Token: Venetian Masquerade Mask", defaultCost: 35, cooldownDays: 0, boardMod: { field: "manorToken", val: "mask" }, desc: "Plays as a gilded Masquerade Mask in Midnight Manor Mystery 3D." },
  { id: "mnr_passage", cat: "cosmetics", tier: "Digital", title: "🕯️ Manor Skill: Secret Fireplace Passage", defaultCost: 45, cooldownDays: 0, boardMod: { field: "manorSecretPassage", val: true }, desc: "Unlocks 🔱 Board Skill in Manor Mystery 3D to warp +4 spaces via secret passage!" },
  { id: "sld_cupid", cat: "cosmetics", tier: "Digital", title: "💘 Slides Token: Winged Cupid Heart", defaultCost: 35, cooldownDays: 0, boardMod: { field: "slidesToken", val: "cupid" }, desc: "Plays as a winged Cupid Heart token in Sparks & Slides 3D." },
  { id: "sld_wings", cat: "cosmetics", tier: "Digital", title: "🪽 Slides Skill: Anti-Slide Angel Wings", defaultCost: 45, cooldownDays: 0, boardMod: { field: "slidesWings", val: true }, desc: "Unlocks 🔱 Board Skill in Sparks & Slides 3D to fly +3 rungs upward!" },
  { id: "trl_berry", cat: "cosmetics", tier: "Digital", title: "🍓 Trail Token: Dipped Strawberry", defaultCost: 35, cooldownDays: 0, boardMod: { field: "trailToken", val: "berry" }, desc: "Plays as a chocolate-dipped 3D Strawberry in Velvet Trail 3D." },
  { id: "trl_rush", cat: "cosmetics", tier: "Digital", title: "🍬 Trail Skill: Sweet Sugar Rush Boost", defaultCost: 40, cooldownDays: 0, boardMod: { field: "trailSugarRush", val: true }, desc: "Unlocks 🔱 Board Skill in Velvet Trail 3D to dash +3 spaces down the trail!" },
  { id: "cg_rubydice", cat: "cosmetics", tier: "Digital", title: "🎲 Translucent Ruby & Gold 3D Dice", defaultCost: 30, cooldownDays: 0, crossMod: "dice", desc: "Upgrades tabletop dice across all games." },
  { id: "slot_upgrade", cat: "cosmetics", tier: "Digital", title: "🔋 Upgrade Power-Up Capacity (+1 Slot)", defaultCost: 45, cooldownDays: 0, slotUpgrade: true, desc: "Expands car ECU capacity up to 4 Power-Up slots + 2 charges!" },
  { id: "pu_recharge", cat: "cosmetics", tier: "Digital", title: "⚡ Power-Up Battery Recharge (+3 Charges)", defaultCost: 25, cooldownDays: 0, puRecharge: true, desc: "Restores +3 active Power-Up charges." },
  ...CAR_POWERUPS_CATALOG.map(p => ({ id: "pu_" + p.id, cat: "cosmetics", tier: "Digital", title: "Power-Up: " + p.name, defaultCost: p.cost, cooldownDays: 0, powerUpId: p.id, desc: p.desc })),
  ...WEATHER_CATALOG.filter(w => w.cost > 0).map(w => ({ id: "wth_" + w.id, cat: "cosmetics", tier: "Digital", title: w.name, defaultCost: w.cost, cooldownDays: 0, weatherId: w.id, desc: w.desc })),
  ...DECAL_CATALOG.filter(d => d.cost > 0).map(d => ({ id: "dec_" + d.id, cat: "cosmetics", tier: "Digital", title: "🎨 Decal: " + d.name, defaultCost: d.cost, cooldownDays: 0, decalId: d.id, desc: "Custom procedural vehicle wrap." })),
  ...EXTRA_WHEELS_CATALOG.map(w => ({ id: "whl_" + w.id, cat: "cosmetics", tier: "Digital", title: w.name, defaultCost: w.cost, cooldownDays: 0, wheelType: w.id, desc: "Custom 3D wheels & tires." })),
  ...ENGINE_CATALOG.map(e => ({ id: e.id, cat: "cosmetics", tier: "Digital", title: "Engine: " + e.name, defaultCost: e.cost, cooldownDays: 0, engineId: e.id, desc: e.bonus }))
];

let activeStoreCategory = "all";
function getFullCatalog() { return [...BASE_STORE_CATALOG, ...(appData.customCatalog || [])]; }
function switchStoreView(v, btn) {
  document.querySelectorAll("#rewardsTab > .card > .sub-pills .sub-pill").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  ["Browse", "Wallet", "Blank", "Settings", "Trophies"].forEach(x => { const el = document.getElementById("storeView" + x); if (el) el.style.display = x.toLowerCase() === v ? "block" : "none"; });
  if (v === "trophies") renderTrophyCase(); else renderRewardsShop();
}
function setStoreCategory(c, btn) { activeStoreCategory = c; document.querySelectorAll("#storeCatFilterBar .sub-pill").forEach(b => b.classList.remove("active")); if (btn) btn.classList.add("active"); renderRewardsShop(); }
function getItemConfig(it) { const ov = appData.storeOverrides[it.id] || {}; return { cost: typeof ov.cost === "number" ? ov.cost : it.defaultCost, p1Enabled: ov.p1Enabled !== false, p2Enabled: ov.p2Enabled !== false }; }
function getCooldownDays(buyer, it) { if (!it.cooldownDays) return 0; const last = appData.cooldowns[buyer + "_" + it.id]; if (!last) return 0; const d = (Date.now() - last) / 86400000; return d < it.cooldownDays ? Math.ceil(it.cooldownDays - d) : 0; }
function createCustomCatalogItem() { const title = document.getElementById("customItemTitle").value.trim(); if (!title) return; appData.customCatalog.push({ id: "cust_" + Date.now(), cat: document.getElementById("customItemCat").value, tier: document.getElementById("customItemTier").value, title, desc: document.getElementById("customItemDesc").value.trim() || "Custom reward.", defaultCost: Number(document.getElementById("customItemCost").value) || 35, cooldownDays: 3, isCustom: true }); document.getElementById("customItemTitle").value = ""; document.getElementById("customItemDesc").value = ""; saveAppData(); renderRewardsShop(); }
function updateCustomCarPaint(pk, part, hexVal) { appData.carMods[pk][part] = hexVal; appData.stats.paintsChanged = (appData.stats.paintsChanged || 0) + 1; saveAppData(); renderGarageTurntable(); if (game.mode) Engine3D.init(); }
function setActiveWeather(weatherId) { appData.weatherState.active = weatherId; saveAppData(); renderRewardsShop(); if (game.mode) Engine3D.init(); const w = WEATHER_CATALOG.find(x => x.id === weatherId); if (w) showToastBanner("🌦️ Weather: " + w.name, w.desc); }
function giftGarageItemToPartner(itemId) { const buyer = document.getElementById("storeActiveShopper")?.value || "p1", recipient = buyer === "p1" ? "p2" : "p1"; document.getElementById("storeActiveShopper").value = recipient; purchaseStoreItem(itemId); document.getElementById("storeActiveShopper").value = buyer; const it = getFullCatalog().find(x => x.id === itemId); if (it) pushSystemChatMessage(buyer, buyer === "p1" ? appData.p1Name : appData.p2Name, "🎁 Pit-Stop Gift: Upgraded " + (recipient === "p1" ? appData.p1Name : appData.p2Name) + "'s ride with " + it.title + "! 🏎️✨", "Co-op gifting!", "chat"); }
function saveCurrentToCarPreset() { const buyer = document.getElementById("storeActiveShopper")?.value || "p1", idx = Number(prompt("Save current build into Loadout Slot 1, 2, or 3:", "1")) - 1; if (![0, 1, 2].includes(idx)) return; appData.carPresets[buyer][idx] = { mods: JSON.parse(JSON.stringify(appData.carMods[buyer])), power: JSON.parse(JSON.stringify(appData.carPowerSystem[buyer])) }; saveAppData(); showToastBanner("💾 Loadout #" + (idx + 1) + " Saved!", "Swap back anytime in 1 tap!"); }
function applySavedCarPreset(idx) { const buyer = document.getElementById("storeActiveShopper")?.value || "p1", preset = appData.carPresets?.[buyer]?.[idx]; if (!preset) return alert("Loadout #" + (idx + 1) + " is empty!"); appData.carMods[buyer] = JSON.parse(JSON.stringify(preset.mods)); appData.carPowerSystem[buyer] = JSON.parse(JSON.stringify(preset.power)); saveAppData(); renderRewardsShop(); renderGarageTurntable(); if (game.mode) Engine3D.init(); showToastBanner("⚡ Loadout #" + (idx + 1) + " Equipped!", "Switched build!"); }

function selectOrBuyVehicleSkin(skinId) {
  const buyer = document.getElementById("storeActiveShopper")?.value || "p1";
  const baseCarId = appData.equippedCars?.[buyer] || "car_default";
  const variants = VEHICLE_SKINS_MAP[baseCarId] || [];
  const skin = variants.find(s => s.skinId === skinId);
  if (!skin) return;
  if (!appData.unlockedSkins.includes(skinId) && skin.cost > 0) {
    if (appData.coins < skin.cost) return alert("Need " + skin.cost + " Love Coins!");
    if (!confirm("Unlock " + skin.name + " for " + skin.cost + " Love Coins?")) return;
    appData.coins -= skin.cost; appData.unlockedSkins.push(skinId); appData.stats.coinsSpent = (appData.stats.coinsSpent || 0) + skin.cost; appData.stats.modsInstalled = (appData.stats.modsInstalled || 0) + 1;
    playTone(880, 0.2); showToastBanner("✨ Body Kit Unlocked!", skin.name + " equipped!");
  } else { playTone(660, 0.12); showToastBanner("🎨 Skin Swapped!", "Equipped " + skin.name + "!"); }
  if (!appData.equippedSkins[buyer]) appData.equippedSkins[buyer] = {};
  appData.equippedSkins[buyer][baseCarId] = skinId;
  saveAppData(); renderGarageSkinBar(); renderGarageTurntable(); if (game.mode) Engine3D.init();
}

function renderGarageSkinBar() {
  const canvas = document.getElementById("garageTurntableCanvas"); if (!canvas || !canvas.parentElement) return;
  let bar = document.getElementById("garageSkinSelectorBar");
  if (!bar) { bar = document.createElement("div"); bar.id = "garageSkinSelectorBar"; bar.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid var(--border);"; canvas.parentElement.appendChild(bar); }
  const buyer = document.getElementById("storeActiveShopper")?.value || "p1", baseCarId = appData.equippedCars?.[buyer] || "car_default", variants = VEHICLE_SKINS_MAP[baseCarId];
  if (!variants || variants.length <= 1) { bar.innerHTML = '<span style="font-size:0.74rem;color:var(--muted);">🎨 Body Kits / Skins: Standard body equipped</span>'; return; }
  const activeSkinId = appData.equippedSkins?.[buyer]?.[baseCarId] || variants[0].skinId;
  bar.innerHTML = '<strong style="font-size:0.75rem;color:var(--gold);">🎨 Body Kits / Skins:</strong>' + variants.map(v => {
    const unlocked = v.cost === 0 || appData.unlockedSkins.includes(v.skinId), isActive = activeSkinId === v.skinId;
    return '<button class="btn ' + (isActive ? 'btn-gold' : 'btn-secondary') + '" style="padding:4px 9px;font-size:0.74rem;" onclick="selectOrBuyVehicleSkin(\'' + v.skinId + '\')">' + (isActive ? '✅ ' + v.name : (unlocked ? v.name : v.name + ' (' + v.cost + ' 🪙)')) + '</button>';
  }).join("");
}

function renderRewardsShop() {
  const sSel = document.getElementById("storeActiveShopper");
  if (sSel && sSel.options.length >= 2) { sSel.options[0].textContent = appData.p1Name; sSel.options[1].textContent = appData.p2Name; }
  const buyer = sSel ? sSel.value : "p1";
  const myWallet = appData.wallet.filter(w => w.owner === buyer && !w.redeemed);
  document.getElementById("walletCountBadge").textContent = myWallet.length;

  const catalog = getFullCatalog(), grid = document.getElementById("rewardsShopGrid");
  grid.innerHTML = catalog.filter(it => (buyer === "p1" ? getItemConfig(it).p1Enabled : getItemConfig(it).p2Enabled) && (activeStoreCategory === "all" || it.cat === activeStoreCategory)).map(it => {
    const cfg = getItemConfig(it), cd = getCooldownDays(buyer, it);
    const ownedCar = it.carId && appData.unlockedCars.includes(it.carId), eqCar = it.carId && appData.equippedCars[buyer] === it.carId;
    const ownedTheme = it.digital && it.digital.startsWith("theme-") && appData.unlockedThemes.includes(it.digital);
    const ownedWeather = it.weatherId && appData.weatherState.unlocked.includes(it.weatherId);
    const ownedDecal = it.decalId && appData.unlockedDecals.includes(it.decalId);
    const ownedWheel = it.wheelType && appData.unlockedWheels.includes(it.wheelType);

    let lbl = "Buy (" + cfg.cost + " 🪙)";
    if (eqCar) lbl = "✅ Equipped"; else if (ownedCar) lbl = "Equip"; else if (ownedTheme) lbl = "Equip Theme";
    else if (ownedWeather) lbl = appData.weatherState.active === it.weatherId ? "✅ Active Weather" : "Activate Weather";
    else if (ownedDecal) lbl = appData.carMods[buyer].decal === it.decalId ? "✅ Applied Decal" : "Apply Decal";
    else if (ownedWheel) lbl = appData.carMods[buyer].wheels === it.wheelType ? "✅ Equipped Rims" : "Equip Rims";
    else if (cd > 0) lbl = "Cooldown (" + cd + "d)";

    const asset = it.carId ? ASSET_MANIFEST[it.carId] : null;
    const thumbHtml = asset ? '<div style="background:#140811;border:1px solid var(--border);border-radius:10px;height:85px;display:flex;align-items:center;justify-content:center;margin-bottom:8px;"><img src="' + asset.png + '" style="max-height:75px;max-width:75px;object-fit:contain;" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';" /><span style="display:none;font-size:2.1rem;">' + asset.fallbackEmoji + '</span></div>' : '';
    return '<div class="mode-card"><div>' + thumbHtml + '<span class="tier-badge tier-' + it.tier.toLowerCase() + '">' + it.tier + '</span><h3 style="margin:6px 0;font-size:0.92rem;">' + escapeHtml(it.title) + '</h3><p style="font-size:0.78rem;color:var(--muted);">' + escapeHtml(it.desc) + '</p></div><div><button class="btn btn-gold" style="width:100%;" ' + (cd > 0 ? 'disabled' : '') + ' onclick="purchaseStoreItem(\'' + it.id + '\')">' + lbl + '</button>' + (it.cat === "cosmetics" ? '<button class="btn btn-secondary" style="margin-top:5px;padding:4px 8px;font-size:0.72rem;width:100%;" onclick="giftGarageItemToPartner(\'' + it.id + '\')">🎁 Buy & Gift</button>' : '') + '</div></div>';
  }).join("");

  if (activeStoreCategory === "cosmetics" || activeStoreCategory === "all") {
    const mods = appData.carMods[buyer];
    const studioCard = document.createElement("div"); studioCard.className = "mode-card"; studioCard.style.borderColor = "var(--gold)";
    studioCard.innerHTML = appData.carMods.spectrumUnlocked
      ? '<div><span class="tier-badge tier-digital">Unlocked Studio</span><h3 style="margin:6px 0;color:var(--gold);">🌈 Full Color Spectrum Studio</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(75px,1fr));gap:6px;margin-bottom:8px;"><label style="font-size:0.72rem;">Body:<br><input type="color" value="' + mods.body + '" onchange="updateCustomCarPaint(\'' + buyer + '\',\'body\',this.value)" style="width:100%;height:32px;border:none;background:none;cursor:pointer;" /></label><label style="font-size:0.72rem;">Trim:<br><input type="color" value="' + mods.trim + '" onchange="updateCustomCarPaint(\'' + buyer + '\',\'trim\',this.value)" style="width:100%;height:32px;border:none;background:none;cursor:pointer;" /></label>' + (mods.underglow ? '<label style="font-size:0.72rem;">Neon:<br><input type="color" value="' + (mods.glow || mods.trim) + '" onchange="updateCustomCarPaint(\'' + buyer + '\',\'glow\',this.value)" style="width:100%;height:32px;border:none;background:none;cursor:pointer;" /></label>' : '') + (mods.booster ? '<label style="font-size:0.72rem;">Flame:<br><input type="color" value="' + (mods.flame || "#f97316") + '" onchange="updateCustomCarPaint(\'' + buyer + '\',\'flame\',this.value)" style="width:100%;height:32px;border:none;background:none;cursor:pointer;" /></label>' : '') + '</div></div><small style="color:var(--z1);">✓ Live-synced to 3D turntable & board!</small>'
      : '<div><span class="tier-badge tier-digital">Starter Finishes</span><h3 style="margin:6px 0;">🎨 Starter Pink & Blue</h3><p style="font-size:0.78rem;color:var(--muted);">Starts with Rose Pink & Electric Blue. Unlock Full Color Spectrum Studio for custom color wheels!</p></div><div style="display:flex;gap:6px;"><button class="btn" style="flex:1;background:#fb7185;" onclick="updateCustomCarPaint(\'' + buyer + '\',\'body\',\'#fb7185\');updateCustomCarPaint(\'' + buyer + '\',\'trim\',\'#fda4af\');">Pink</button><button class="btn" style="flex:1;background:#0284c7;" onclick="updateCustomCarPaint(\'' + buyer + '\',\'body\',\'#38bdf8\');updateCustomCarPaint(\'' + buyer + '\',\'trim\',\'#7dd3fc\');">Blue</button></div>';

    const curW = appData.weatherState?.active || "clear";
    const wCard = document.createElement("div"); wCard.className = "mode-card"; wCard.style.borderColor = "#38bdf8";
    wCard.innerHTML = '<div><span class="tier-badge tier-digital">Arena Atmosphere</span><h3 style="margin:6px 0;color:#7dd3fc;">🌦️ Active 3D Weather & Hazards</h3><p style="font-size:0.78rem;color:var(--muted);">Rain, Snow & Sandstorms create puddles & block shortcuts unless upgraded!</p><select onchange="setActiveWeather(this.value)">' + WEATHER_CATALOG.filter(w => appData.weatherState.unlocked.includes(w.id)).map(w => '<option value="' + w.id + '" ' + (w.id === curW ? 'selected' : '') + '>' + w.name + '</option>').join("") + '</select></div>';
    grid.prepend(studioCard); grid.prepend(wCard);
  }

  document.getElementById("walletGrid").innerHTML = myWallet.map(w => '<div class="wallet-card"><div><span class="tier-badge tier-' + (w.tier || "Sweet").toLowerCase() + '">' + w.tier + '</span><h3 style="margin:6px 0;color:var(--gold);">' + escapeHtml(w.title) + '</h3><p style="font-size:0.8rem;color:var(--muted);">' + escapeHtml(w.desc) + '</p></div><div style="display:flex;gap:6px;"><button class="btn" style="flex:1;" onclick="redeemWalletCoupon(' + w.uid + ',\'now\')">Redeem Now</button><button class="btn btn-secondary" style="flex:1;" onclick="redeemWalletCoupon(' + w.uid + ',\'calendar\')">📅 Schedule</button></div></div>').join("") || '<div style="color:var(--muted);">Wallet is empty.</div>';
  document.getElementById("partnerStoreSettingsList").innerHTML = catalog.filter(i => !i.digital && !i.carId && i.cat !== "cosmetics").map(it => { const cfg = getItemConfig(it); return '<div class="list-row"><div><strong>' + escapeHtml(it.title) + '</strong></div><div style="display:flex;gap:8px;align-items:center;"><label style="font-size:0.74rem;"><input type="checkbox" ' + (cfg.p1Enabled ? 'checked' : '') + ' onchange="appData.storeOverrides[\'' + it.id + '\']={...getItemConfig({id:\'' + it.id + '\',defaultCost:' + it.defaultCost + '}),p1Enabled:this.checked};saveAppData();" /> ' + escapeHtml(appData.p1Name) + '</label><label style="font-size:0.74rem;"><input type="checkbox" ' + (cfg.p2Enabled ? 'checked' : '') + ' onchange="appData.storeOverrides[\'' + it.id + '\']={...getItemConfig({id:\'' + it.id + '\',defaultCost:' + it.defaultCost + '}),p2Enabled:this.checked};saveAppData();" /> ' + escapeHtml(appData.p2Name) + '</label><input type="number" value="' + cfg.cost + '" style="width:68px;padding:4px;" onchange="appData.storeOverrides[\'' + it.id + '\']={...getItemConfig({id:\'' + it.id + '\',defaultCost:' + it.defaultCost + '}),cost:Number(this.value)};saveAppData();" /> 🪙</div></div>'; }).join("");
  renderGarageTurntable();
}

