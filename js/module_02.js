function endRelationshipPause() { if (pauseInterval) clearInterval(pauseInterval); document.getElementById("pauseTimerBanner").style.display = "none"; openRepairChecklistModal(); }

const REPAIR_NEEDS = ["🤗 A 30-second silent hug before we say another word", "👂 Just 5 minutes of feeling heard without interruption or fixing", "💧 A glass of water & sitting next to each other calmly", "🌅 A gentle fresh start tomorrow morning when rested", "❤️ Reassurance that we're okay and on the same team"];
function openRepairChecklistModal() {
  document.getElementById("repairOptionsList").innerHTML = REPAIR_NEEDS.map(n => '<label class="list-row" style="cursor:pointer;"><span style="font-size:0.84rem;">' + n + '</span><input type="checkbox" class="repair-chk" value="' + escapeHtml(n) + '" style="width:18px;height:18px;" /></label>').join("");
  document.getElementById("repairChecklistModal").classList.add("open");
}
function submitRepairNeed() {
  const who = document.getElementById("repairPartnerSelect").value, sn = who === "p1" ? appData.p1Name : appData.p2Name;
  const checked = Array.from(document.querySelectorAll(".repair-chk:checked")).map(c => c.value);
  if (!checked.length) return alert("Pick at least one repair need.");
  appData.stats.repairsDone = (appData.stats.repairsDone || 0) + 1;
  pushSystemChatMessage(who, sn, "🕊️ Repair Request:\n• " + checked.join("\n• "), "Good job choosing repair over winning! (+10 🪙)", "checkin");
  awardCoins(10, "Completed Post-Conflict Repair Check-In!");
  document.getElementById("repairChecklistModal").classList.remove("open");
}

const FALLBACK_PROMPTS = ["What is one small thing I did recently that made you feel deeply loved or appreciated?", "If we could teleport anywhere together for 24 hours with zero responsibilities, what would we do?", "What is a favorite memory of us from this past year that still makes you smile?"];
async function generateDailyBlindPrompt() {
  const btn = document.getElementById("newPromptBtn"); btn.disabled = true; btn.textContent = "Generating...";
  const apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  let newQ = FALLBACK_PROMPTS[Math.floor(Math.random() * FALLBACK_PROMPTS.length)];
  if (apiKey) {
    try {
      const res = await fetch(getGeminiEndpoint(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Generate one warm, emotionally connecting daily relationship question for a couple to answer blindly and compare. Output ONLY the single question." }] }] })
      });
      const data = await res.json(); const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim(); if (txt) newQ = txt;
    } catch (e) {}
  }
  appData.dailyPrompt = newQ; appData.p1DailyAns = ""; appData.p2DailyAns = ""; appData.dailyRewarded = false;
  document.getElementById("dailyPromptQuestion").textContent = newQ;
  btn.disabled = false; btn.textContent = "✨ New Gemini Prompt"; renderBlindReveal(); saveAppData();
}
function submitBlindAnswer(who) {
  const val = document.getElementById(who + "BlindInp").value.trim(); if (!val) return;
  if (who === "p1") appData.p1DailyAns = val; else appData.p2DailyAns = val;
  if (appData.p1DailyAns && appData.p2DailyAns && !appData.dailyRewarded) {
    appData.dailyRewarded = true; appData.weeklyDone = Math.min(appData.weeklyGoal, appData.weeklyDone + 1);
    appData.stats.blindReveals = (appData.stats.blindReveals || 0) + 1;
    awardCoins(15, "Both answered Daily Blind Reveal!");
  }
  renderBlindReveal(); saveAppData();
}
function renderBlindReveal() {
  const box = document.getElementById("blindRevealBoxes"); if (!box) return;
  const both = !!(appData.p1DailyAns && appData.p2DailyAns);
  const side = (k, n, a, c) => both
    ? '<div style="background:#140811;border:1px solid ' + c + ';border-radius:10px;padding:10px;"><strong style="color:' + c + ';">' + escapeHtml(n) + ':</strong><p style="margin:6px 0 0;font-size:0.86rem;">' + escapeHtml(a) + '</p></div>'
    : (a ? '<div style="background:#140811;border:1px dashed ' + c + ';border-radius:10px;padding:10px;color:var(--z1);">🔒 ' + escapeHtml(n) + ' locked in! Waiting for partner...</div>'
         : '<div style="background:#140811;border:1px solid var(--border);border-radius:10px;padding:10px;"><strong style="color:' + c + ';">' + escapeHtml(n) + '</strong><textarea id="' + k + 'BlindInp" rows="2" placeholder="Private answer..." style="margin:6px 0;"></textarea><button class="btn" style="padding:5px 10px;" onclick="submitBlindAnswer(\'' + k + '\')">Lock In</button></div>');
  box.innerHTML = side("p1", appData.p1Name, appData.p1DailyAns, "#fb7185") + side("p2", appData.p2Name, appData.p2DailyAns, "#fbbf24");
}

const LL_IDEAS = {
  "Words of Affirmation": ["Send one specific text praising something your partner handled well this week.", "Look your partner in the eyes tonight and name two things you admire about them."],
  "Quality Time": ["Put both phones in another room for 20 minutes of uninterrupted talking or cuddling.", "Take a 15-minute evening walk together with zero errands."],
  "Physical Touch": ["Give your partner a slow 60-second hug the next time you see them.", "Offer a 5-minute shoulder or hand rub while relaxing tonight."],
  "Acts of Service": ["Take one small chore off your partner's plate tonight without being asked.", "Bring them their favorite drink or plugged-in charger."],
  "Receiving Gifts": ["Pick up their favorite $3 snack or drink on your way home.", "Save a song or photo in the Memory Box that reminded you of them."]
};
let llIdx = 0;
function renderLoveLangReminder() {
  const b = document.getElementById("llReminderText"); if (!b) return;
  const i1 = (LL_IDEAS[appData.p2LoveLang] || LL_IDEAS["Quality Time"])[llIdx % 2];
  const i2 = (LL_IDEAS[appData.p1LoveLang] || LL_IDEAS["Words of Affirmation"])[llIdx % 2];
  b.innerHTML = "<div><strong style='color:#fb7185;'>For " + escapeHtml(appData.p1Name) + " → " + escapeHtml(appData.p2Name) + ":</strong> " + escapeHtml(i1) + "</div><div style='margin-top:4px;'><strong style='color:#fbbf24;'>For " + escapeHtml(appData.p2Name) + " → " + escapeHtml(appData.p1Name) + ":</strong> " + escapeHtml(i2) + "</div>";
}
function nextLoveLangReminder() { llIdx++; renderLoveLangReminder(); }
function completeLoveLangReminder() { appData.stats.llActions = (appData.stats.llActions || 0) + 1; awardCoins(5, "Completed Love Language Micro-Action!"); nextLoveLangReminder(); }

function dropGratitudeNote() {
  const inp = document.getElementById("gratitudeInput"), who = document.getElementById("gratitudeSender").value; if (!inp.value.trim()) return;
  appData.gratitudeJar.unshift({ id: Date.now(), author: who === "p1" ? appData.p1Name : appData.p2Name, text: inp.value.trim(), date: new Date().toLocaleDateString() });
  appData.stats.gratitudeNotes = appData.gratitudeJar.length;
  inp.value = ""; updateGratitudeUI(); saveAppData();
}
function updateGratitudeUI() { const c = document.getElementById("gratitudeCount"); if (c) c.textContent = appData.gratitudeJar.length; }
function openGratitudeRecap() {
  const box = document.getElementById("gratitudeRecapBox"); box.style.display = "block";
  if (!appData.gratitudeJar.length) { box.innerHTML = "<em>Jar is empty—drop your first thank-you note above!</em>"; return; }
  box.innerHTML = "<strong style='color:var(--gold);'>✨ Highlight Reel:</strong><br>" + appData.gratitudeJar.map(n => "• <strong>" + escapeHtml(n.author) + ":</strong> " + escapeHtml(n.text)).join("<br>");
  awardCoins(15, "Reviewed Weekly Gratitude Jar Recap!");
}

/* =========================================================
   4. PERSISTENT MUSIC PLAYER & OUR SPACE (MYSPACE BOARD)
   ========================================================= */
function convertToEmbedUrl(rawUrl) {
  const url = rawUrl.trim(); if (!url) return "";
  if (url.includes("spotify.com")) return url.replace("spotify.com", "spotify.com").split("?")[0];
  const listMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  if ((url.includes("youtube.com") || url.includes("youtu.be")) && listMatch) return "https://youtube.com" + listMatch[1] + "&autoplay=1";
  const vidMatch = url.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
  if (vidMatch) return "https://youtube.com" + vidMatch[1] + "?autoplay=1";
  return url;
}
function loadMusicEmbed(customUrl) {
  const raw = customUrl || document.getElementById("musicUrlInput").value.trim();
  if (!raw) return alert("Paste a Spotify, YouTube, or YouTube Music link first!");
  appData.musicEmbedUrl = convertToEmbedUrl(raw);
  document.getElementById("musicUrlInput").value = raw;
  renderMusicEmbed(); saveAppData();
}
function renderMusicEmbed() {
  const box = document.getElementById("musicEmbedContainer"); if (!box) return;
  if (!appData.musicEmbedUrl) { box.style.display = "none"; return; }
  const h = appData.musicEmbedUrl.includes("spotify.com") ? "80" : "115";
  box.style.display = "block";
  box.innerHTML = '<iframe src="' + escapeHtml(appData.musicEmbedUrl) + '" width="100%" height="' + h + '" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>';
}
function toggleMusicEmbedCollapse() {
  const box = document.getElementById("musicEmbedContainer"), btn = document.getElementById("togglePlayerVisBtn");
  if (!box || !appData.musicEmbedUrl) return;
  const hidden = box.style.display === "none";
  box.style.display = hidden ? "block" : "none"; btn.textContent = hidden ? "Hide Player" : "Show Player";
}
function playProfileSong(pk) {
  const prof = appData.mySpace[pk];
  if (!prof || !prof.songUrl) return alert("Paste a Spotify or YouTube link into " + (pk === "p1" ? appData.p1Name : appData.p2Name) + "'s Profile Song box first!");
  loadMusicEmbed(prof.songUrl);
  showToastBanner("🎵 Playing Profile Song", prof.songTitle || "Loaded into persistent player!");
}
function saveMySpaceProfiles() {
  appData.mySpace.p1 = { mood: document.getElementById("msP1Mood").value, songTitle: document.getElementById("msP1SongTitle").value, songUrl: document.getElementById("msP1SongUrl").value, bio: document.getElementById("msP1Bio").value };
  appData.mySpace.p2 = { mood: document.getElementById("msP2Mood").value, songTitle: document.getElementById("msP2SongTitle").value, songUrl: document.getElementById("msP2SongUrl").value, bio: document.getElementById("msP2Bio").value };
  saveAppData();
}
function postBulletin() {
  const author = document.getElementById("bulletinAuthor").value, inp = document.getElementById("bulletinText"), text = inp.value.trim();
  if (!text) return;
  appData.mySpace.bulletins.unshift({ id: Date.now(), author, text, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), hearts: 0, replies: [] });
  inp.value = ""; renderMySpace(); saveAppData(); awardCoins(5, "Posted on Our Daily Bulletin Wall!");
}
function heartBulletin(id) { const b = appData.mySpace.bulletins.find(x => x.id === id); if (b) { b.hearts = (b.hearts || 0) + 1; renderMySpace(); saveAppData(); } }
function replyBulletin(id) { const b = appData.mySpace.bulletins.find(x => x.id === id); if (!b) return; const r = prompt("Write a quick reply:"); if (r && r.trim()) { if (!b.replies) b.replies = []; b.replies.push(r.trim()); renderMySpace(); saveAppData(); } }
function renderMySpace() {
  const p1H = document.getElementById("msP1Header"), p2H = document.getElementById("msP2Header");
  if (p1H) p1H.textContent = appData.p1Name + "'s Space"; if (p2H) p2H.textContent = appData.p2Name + "'s Space";
  const ms = appData.mySpace;
  if (document.getElementById("msP1Mood")) {
    document.getElementById("msP1Mood").value = ms.p1.mood || ""; document.getElementById("msP1SongTitle").value = ms.p1.songTitle || ""; document.getElementById("msP1SongUrl").value = ms.p1.songUrl || ""; document.getElementById("msP1Bio").value = ms.p1.bio || "";
    document.getElementById("msP2Mood").value = ms.p2.mood || ""; document.getElementById("msP2SongTitle").value = ms.p2.songTitle || ""; document.getElementById("msP2SongUrl").value = ms.p2.songUrl || ""; document.getElementById("msP2Bio").value = ms.p2.bio || "";
  }
  const feed = document.getElementById("bulletinFeedList"); if (!feed) return;
  feed.innerHTML = (ms.bulletins || []).map(b => {
    const an = b.author === "p1" ? appData.p1Name : appData.p2Name, col = b.author === "p1" ? "#fb7185" : "#fbbf24";
    const rep = (b.replies || []).map(r => '<div style="font-size:0.78rem;color:var(--muted);margin-top:4px;padding-left:10px;border-left:2px solid var(--border);">💬 ' + escapeHtml(r) + '</div>').join("");
    return '<div style="background:#140811;border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-bottom:8px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><strong style="color:' + col + ';font-size:0.84rem;">' + escapeHtml(an) + '</strong><small style="color:var(--muted);">' + escapeHtml(b.time) + '</small></div>' +
      '<div style="font-size:0.88rem;line-height:1.45;margin-bottom:6px;">' + escapeHtml(b.text) + '</div>' + rep +
      '<div style="display:flex;gap:6px;margin-top:8px;"><button class="btn btn-secondary" style="padding:3px 8px;font-size:0.74rem;" onclick="heartBulletin(' + b.id + ')">❤️ ' + (b.hearts || 0) + '</button><button class="btn btn-secondary" style="padding:3px 8px;font-size:0.74rem;" onclick="replyBulletin(' + b.id + ')">💬 Comment</button><button class="btn btn-danger" style="padding:3px 7px;font-size:0.72rem;margin-left:auto;" onclick="appData.mySpace.bulletins=appData.mySpace.bulletins.filter(x=>x.id!==' + b.id + ');renderMySpace();saveAppData();">✕</button></div></div>';
  }).join("");
}

/* =========================================================
   5. QUIZZES, COUNSELOR, ARGUMENT ANALYZER, LIVE LISTENER,
      VAULT (WITH PRIVACY) & MASTER PARTNERSHIP AGREEMENT
   ========================================================= */
function saveQuizProfiles() {
  appData.p1LoveLang = document.getElementById("p1LoveLang").value; appData.p2LoveLang = document.getElementById("p2LoveLang").value;
  appData.p1Attachment = document.getElementById("p1Attachment").value; appData.p2Attachment = document.getElementById("p2Attachment").value;
  document.getElementById("loveLangComparison").innerHTML = "<strong>" + escapeHtml(appData.p1Name) + "</strong>: <span style='color:#fb7185;'>" + appData.p1LoveLang + "</span> | <strong>" + escapeHtml(appData.p2Name) + "</strong>: <span style='color:#fbbf24;'>" + appData.p2LoveLang + "</span>";
  const pair = appData.p1Attachment + " + " + appData.p2Attachment;
  document.getElementById("attachmentGuideBox").innerHTML = pair.includes("Anxious") && pair.includes("Avoidant")
    ? "<strong>Anxious + Avoidant Playbook:</strong> Offer a clear return time when needing space (<em>\"I love you, I need 20 minutes to recharge and I'll come right back\"</em>) so reassurance stays high."
    : "<strong>Pairing (" + pair + "):</strong> Use direct 'I-statements' and check each other's Mental Capacity sliders before tackling heavy topics.";
  renderLoveLangReminder(); saveAppData();
}

const PROFILE_DISCOVERY_QS = [
  { q: "1. After a tough day, what makes you feel most cared for?", opts: [{ label: "Hearing 'I'm proud of you' or getting a sweet text", ll: "Words of Affirmation" }, { label: "Sitting together with phones put away", ll: "Quality Time" }, { label: "A long, tight hug or back rub", ll: "Physical Touch" }, { label: "Having dinner or a chore handled for me", ll: "Acts of Service" }, { label: "A small surprise treat or thoughtful gift", ll: "Receiving Gifts" }] },
  { q: "2. What hurts your feelings fastest in a relationship?", opts: [{ label: "Harsh criticism or lack of appreciation", ll: "Words of Affirmation" }, { label: "Distracted half-listening while on phones", ll: "Quality Time" }, { label: "Going days without affectionate touch", ll: "Physical Touch" }, { label: "Broken promises or carrying all the chores alone", ll: "Acts of Service" }, { label: "Forgetting special dates or milestones", ll: "Receiving Gifts" }] },
  { q: "3. When conflict or distance pops up, what is your natural gut reaction?", opts: [{ label: "I feel anxious and want to talk & fix it immediately", att: "Anxious" }, { label: "I feel overwhelmed and want space to cool off alone first", att: "Avoidant" }, { label: "I crave closeness but also feel nervous about getting hurt", att: "Fearful" }, { label: "I feel steady—open to talking calmly or taking a short breather", att: "Secure" }] },
  { q: "4. How comfortable are you leaning on your partner when stressed?", opts: [{ label: "I worry I might be 'too much' or fear they'll pull away", att: "Anxious" }, { label: "I strongly prefer handling my stress independently", att: "Avoidant" }, { label: "I want support but struggle to ask out loud", att: "Fearful" }, { label: "Very comfortable—we're a team", att: "Secure" }] }
];
function renderScoredProfileQuiz() {
  const sel = document.getElementById("profileQuizTarget");
  if (sel && sel.options.length >= 2) { sel.options[0].textContent = "Taking Quiz as " + appData.p1Name; sel.options[1].textContent = "Taking Quiz as " + appData.p2Name; }
  const box = document.getElementById("scoredProfileQuizBox"); if (!box) return;
  box.innerHTML = PROFILE_DISCOVERY_QS.map((item, qIdx) =>
    '<div style="background:#140811;border:1px solid var(--border);border-radius:10px;padding:9px;margin-bottom:7px;"><div style="font-size:0.83rem;font-weight:700;margin-bottom:5px;">' + item.q + '</div>' +
    item.opts.map((o, oIdx) => '<label style="display:block;font-size:0.78rem;color:var(--muted);padding:3px 0;cursor:pointer;"><input type="radio" name="pq_q_' + qIdx + '" data-ll="' + (o.ll || "") + '" data-att="' + (o.att || "") + '" ' + (oIdx === 0 ? 'checked' : '') + ' style="accent-color:var(--gold);margin-right:6px;" />' + o.label + '</label>').join("") + '</div>'
  ).join("");
}
function scoreAndSaveProfileQuiz() {
  const who = document.getElementById("profileQuizTarget").value, llC = {}, attC = {};
  PROFILE_DISCOVERY_QS.forEach((_, idx) => { const p = document.querySelector('input[name="pq_q_' + idx + '"]:checked'); if (!p) return; if (p.dataset.ll) llC[p.dataset.ll] = (llC[p.dataset.ll] || 0) + 1; if (p.dataset.att) attC[p.dataset.att] = (attC[p.dataset.att] || 0) + 1; });
  const topLL = Object.keys(llC).sort((a, b) => llC[b] - llC[a])[0] || "Quality Time";
  const topAtt = Object.keys(attC).sort((a, b) => attC[b] - attC[a])[0] || "Secure";
  document.getElementById(who + "LoveLang").value = topLL; document.getElementById(who + "Attachment").value = topAtt;
  appData.stats.quizzesDone = (appData.stats.quizzesDone || 0) + 1;
  saveQuizProfiles(); awardCoins(15, (who === "p1" ? appData.p1Name : appData.p2Name) + " discovered: " + topLL + " & " + topAtt + "!");
}

const QUIZ_QS = ["What is your partner's #1 comfort meal after a stressful day?", "What song or place immediately reminds you of us?", "When we disagree, what helps you feel heard fastest?"];
function renderCoupleQuiz() {
  document.getElementById("coupleQuizQ").textContent = QUIZ_QS[appData.quizIdx % QUIZ_QS.length];
  const both = !!(appData.p1QuizAns && appData.p2QuizAns);
  const side = (k, n, a, c) => both ? '<div style="background:#140811;border:1px solid ' + c + ';border-radius:10px;padding:9px;"><strong style="color:' + c + ';">' + escapeHtml(n) + ':</strong> ' + escapeHtml(a) + '</div>'
    : (a ? '<div style="background:#140811;border:1px dashed ' + c + ';border-radius:10px;padding:9px;color:var(--z1);">🔒 ' + escapeHtml(n) + ' answered!</div>'
         : '<div style="background:#140811;border:1px solid var(--border);border-radius:10px;padding:9px;"><input type="text" id="' + k + 'QInp" placeholder="' + escapeHtml(n) + '\'s answer..." style="margin-bottom:6px;" /><button class="btn btn-secondary" onclick="submitQuizAns(\'' + k + '\')">Submit</button></div>');
  document.getElementById("coupleQuizArea").innerHTML = side("p1", appData.p1Name, appData.p1QuizAns, "#fb7185") + side("p2", appData.p2Name, appData.p2QuizAns, "#fbbf24");
}
function submitQuizAns(k) {
  const v = document.getElementById(k + "QInp").value.trim(); if (!v) return;
  if (k === "p1") appData.p1QuizAns = v; else appData.p2QuizAns = v;
  if (appData.p1QuizAns && appData.p2QuizAns && !appData.quizRewarded) { appData.quizRewarded = true; appData.stats.quizzesDone = (appData.stats.quizzesDone || 0) + 1; awardCoins(15, "Completed Couples Quiz!"); }
  renderCoupleQuiz(); saveAppData();
}
function nextCoupleQuizQuestion() { appData.quizIdx++; appData.p1QuizAns = ""; appData.p2QuizAns = ""; appData.quizRewarded = false; renderCoupleQuiz(); saveAppData(); }

function showCommScript(type) {
  const m = {
    startup: "<strong>Soft Start-Up:</strong> <em>\"I feel [emotion] about [specific situation], and what would help me most right now is [positive request].\"</em>",
    repair: "<strong>Repair Attempt:</strong> <em>\"I care way more about us than winning this point. Can we take a 5-minute hug break and restart gently?\"</em>",
    overwhelmed: "<strong>Low Capacity:</strong> <em>\"My mental battery is at 20% today. I love being near you—I just need a cozy, low-decision evening.\"</em>",
    appreciation: "<strong>Deep Appreciation:</strong> <em>\"I noticed how you [specific action] today, and it made me feel so cared for.\"</em>"
  };
  document.getElementById("commScriptDisplay").innerHTML = m[type] || m.startup;
}

async function askRelationshipCounselor() {
  const q = document.getElementById("counselorInput").value.trim(), out = document.getElementById("counselorResponseBox"), btn = document.getElementById("askCounselorBtn");
  if (!q) return alert("Enter a question for the counselor.");
  btn.disabled = true; btn.textContent = "Reflecting..."; out.style.display = "block";
  appData.stats.counselorUses = (appData.stats.counselorUses || 0) + 1;
  const apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  if (apiKey) {
    try {
      const res = await fetch(getGeminiEndpoint(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "You are a warm, neutral couples counselor. Validate both partners, give 2 gentle action steps, and 1 word-for-word script. Question: " + q }] }] })
      });
      const data = await res.json(); const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (txt) { out.innerHTML = txt.replace(/\n/g, "<br>"); btn.disabled = false; btn.textContent = "Ask Counselor"; saveAppData(); return; }
    } catch (e) {}
  }
  out.innerHTML = "<strong>1. Shared View:</strong> Friction usually comes from tired batteries rather than bad intent.<br><strong>2. Tonight:</strong> Keep talks under 10 minutes if Mental Capacity is below 50%, and mirror back what you heard before replying.<br><strong>3. Try Saying:</strong> <em>\"We're on the same team—help me understand what feels hardest for you right now.\"</em>";
  btn.disabled = false; btn.textContent = "Ask Counselor"; saveAppData();
}

/* Vault, Partnership Agreement, Argument Analyzer & Live Listener */
const VAULT_TRIGGER_KEYWORDS = /\b(we agreed|i promise|we decided|from now on|let's make a rule|our rule|boundary|never again|every week|budget|chores|schedule|apologize|commit|deal)\b/i;
let pendingReviewBullets = [];

function toggleVaultPrivacy(isEnabled) {
  appData.vaultEnabled = isEnabled; applyVaultPrivacyState(); saveAppData();
  showToastBanner(isEnabled ? "🔐 Vault Enabled" : "🔒 Vault Turned Off", isEnabled ? "Vault memory checks are active." : "Vault paused & hidden for privacy.");
}
function applyVaultPrivacyState() {
  const enabled = appData.vaultEnabled !== false;
  const chk = document.getElementById("vaultPrivacyToggle"), bodyEl = document.getElementById("vaultActiveBody"), noticeEl = document.getElementById("vaultDisabledNotice");
  const saveVaultBtn = document.querySelector("#sessionReviewCard button[onclick*=\"'vault'\"]");
  if (chk) chk.checked = enabled;
  if (bodyEl) bodyEl.style.display = enabled ? "block" : "none";
  if (noticeEl) noticeEl.style.display = enabled ? "none" : "block";
  if (saveVaultBtn) saveVaultBtn.style.display = enabled ? "inline-block" : "none";
}
function wipeVaultData() {
  if (!confirm("Permanently erase all saved quotes in the Relationship Vault? (Your Master Partnership Agreement stays untouched.)")) return;
  appData.vaultEntries = []; renderVaultAndAgreement(); saveAppData();
  showToastBanner("🗑️ Vault Wiped", "All stored Vault quotes have been permanently cleared.");
}

function manualPinToVault() {
  if (appData.vaultEnabled === false) return alert("Turn Vault Active on first.");
  const whoKey = document.getElementById("vaultSpeakerSelect").value, quote = document.getElementById("vaultManualQuote").value.trim();
  if (!quote) return alert("Enter the exact statement or decision you want to pin.");
  const speakerName = whoKey === "p1" ? appData.p1Name : (whoKey === "p2" ? appData.p2Name : "Both Agreed");
  appData.vaultEntries.unshift({ id: Date.now(), speaker: speakerName, quote, tag: "Pinned Statement", date: new Date().toLocaleDateString() });
  appData.stats.vaultPins = (appData.stats.vaultPins || 0) + 1;
  document.getElementById("vaultManualQuote").value = ""; renderVaultAndAgreement(); saveAppData();
  showToastBanner("📌 Pinned to Vault", "Saved statement for future neutral reference.");
}

function renderVaultAndAgreement() {
  const vSel = document.getElementById("vaultSpeakerSelect");
  if (vSel && vSel.options.length >= 2) { vSel.options[0].textContent = appData.p1Name; vSel.options[1].textContent = appData.p2Name; }
  const vList = document.getElementById("vaultEntriesList");
  if (vList) {
    vList.innerHTML = appData.vaultEntries.map(v =>
      '<div class="list-row"><div><span class="badge badge-z2">' + escapeHtml(v.speaker) + '</span> <small style="color:var(--muted);">' + escapeHtml(v.date) + ' • ' + escapeHtml(v.tag || "Vault") + '</small><div style="font-size:0.84rem;margin-top:4px;">"' + escapeHtml(v.quote) + '"</div></div><button class="btn btn-danger" style="padding:3px 7px;font-size:0.72rem;" onclick="appData.vaultEntries=appData.vaultEntries.filter(x=>x.id!==' + v.id + ');renderVaultAndAgreement();saveAppData();">✕</button></div>'
    ).join("") || '<small style="color:var(--muted);">No statements pinned in the Vault yet.</small>';
  }
  const sections = Object.keys(appData.partnershipAgreement);
  const idxBar = document.getElementById("agreementIndexBar");
  if (idxBar) {
    idxBar.innerHTML = '<strong style="font-size:0.74rem;color:var(--gold);align-self:center;">INDEX:</strong>' +
      sections.map((sec, i) => '<button class="sub-pill" style="padding:4px 9px;font-size:0.74rem;" onclick="document.getElementById(\'agr_sec_' + i + '\').scrollIntoView({behavior:\'smooth\'})">' + escapeHtml(sec) + '</button>').join("");
  }
  const secBox = document.getElementById("agreementSectionsDisplay");
  if (secBox) {
    secBox.innerHTML = sections.map((sec, sIdx) => {
      const rules = appData.partnershipAgreement[sec] || [];
      return '<div id="agr_sec_' + sIdx + '" style="background:#140811;border:1px solid var(--border);border-radius:10px;padding:10px;margin-bottom:8px;"><strong style="color:var(--gold);font-size:0.88rem;">' + escapeHtml(sec) + '</strong><ul style="margin:6px 0 0;padding-left:18px;font-size:0.82rem;line-height:1.5;">' +
        rules.map((r, rIdx) => '<li style="margin-bottom:4px;">' + escapeHtml(r) + ' <span style="cursor:pointer;color:#fb7185;font-size:0.72rem;margin-left:6px;" onclick="appData.partnershipAgreement[\'' + sec.replace(/'/g, "\\'") + '\'].splice(' + rIdx + ',1);renderVaultAndAgreement();saveAppData();">[✕]</span></li>').join("") + '</ul></div>';
    }).join("");
  }
}

function addAgreementBullet() {
  const sec = document.getElementById("agreementAddSection").value, inp = document.getElementById("agreementAddRule"), rule = inp.value.trim();
  if (!rule) return;
  if (!appData.partnershipAgreement[sec]) appData.partnershipAgreement[sec] = [];
  appData.partnershipAgreement[sec].push(rule);
  appData.stats.vaultPins = (appData.stats.vaultPins || 0) + 1;
  inp.value = ""; renderVaultAndAgreement(); saveAppData();
}

function exportAgreementMarkdown() {
  let md = "# MASTER PARTNERSHIP AGREEMENT (" + appData.p1Name + " & " + appData.p2Name + ")\n\n";
  Object.keys(appData.partnershipAgreement).forEach(sec => { md += "## " + sec + "\n"; appData.partnershipAgreement[sec].forEach(r => { md += "- " + r + "\n"; }); md += "\n"; });
  if (navigator.clipboard) navigator.clipboard.writeText(md).catch(() => {});
  alert("Copied full Master Partnership Agreement to clipboard!");
}

async function askGeminiVaultCheck() {
  if (appData.vaultEnabled === false) return alert("Vault is turned OFF for privacy.");
  const query = document.getElementById("vaultQueryInput").value.trim(), out = document.getElementById("vaultQueryOutput"), btn = document.getElementById("vaultAskBtn");
  if (!query) return alert("Ask a question about a past agreement or statement.");
  btn.disabled = true; btn.textContent = "Checking..."; out.style.display = "block";
  const vaultContext = appData.vaultEntries.map(v => "[" + v.date + " - " + v.speaker + "]: " + v.quote).join("\n");
  const agrContext = Object.entries(appData.partnershipAgreement).map(([sec, list]) => sec + ":\n" + list.map(r => "- " + r).join("\n")).join("\n\n");
  const apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  if (apiKey) {
    try {
      const res = await fetch(getGeminiEndpoint(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "You are a neutral couples record-keeper. Answer strictly using the saved Vault and Partnership Agreement below. Quote exact statements and dates.\n\nVAULT:\n" + vaultContext + "\n\nPARTNERSHIP AGREEMENT:\n" + agrContext + "\n\nQUESTION: " + query }] }] })
      });
      const data = await res.json(); const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (txt) { out.innerHTML = txt.replace(/\n/g, "<br>"); btn.disabled = false; btn.textContent = "🔎 Check Vault"; return; }
    } catch (e) {}
  }
  const words = query.toLowerCase().split(/\W+/).filter(w => w.length > 3);
  const mv = appData.vaultEntries.filter(v => words.some(w => v.quote.toLowerCase().includes(w)));
  const ma = []; Object.entries(appData.partnershipAgreement).forEach(([sec, rules]) => rules.forEach(r => { if (words.some(w => r.toLowerCase().includes(w))) ma.push("[" + sec + "] " + r); }));
  out.innerHTML = (mv.length || ma.length)
    ? "<strong style='color:var(--gold);'>📖 Matching Records:</strong><br>" + mv.map(v => "• <strong>Vault (" + escapeHtml(v.speaker) + "):</strong> \"" + escapeHtml(v.quote) + "\"").join("<br>") + (mv.length && ma.length ? "<br>" : "") + ma.map(a => "• <strong>Agreement:</strong> " + escapeHtml(a)).join("<br>")
    : "<em>No exact match found in the Vault or Agreement yet.</em>";
  btn.disabled = false; btn.textContent = "🔎 Check Vault";
}

async function checkTextAgainstVaultAndAgreement(textSnippet, speakAloud = false) {
  if (appData.vaultEnabled === false) return null;
  const vaultContext = appData.vaultEntries.map(v => v.speaker + ": " + v.quote).join(" | ");
  const agrContext = Object.values(appData.partnershipAgreement).flat().join(" | ");
  const apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  if (apiKey) {
    try {
      const res = await fetch(getGeminiEndpoint(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Compare this snippet against the saved Vault & Agreement. If there is an agreement violation or memory mismatch, write ONE short gentle sentence starting with 'Hey guys, quick check from your agreement...'. Otherwise reply NONE.\n\nRECORDS: " + vaultContext + " || " + agrContext + "\n\nSNIPPET: " + textSnippet }] }] })
      });
      const data = await res.json(); const reply = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
      if (reply && reply !== "NONE") { if (speakAloud) speakAuditoryGuidance(reply); return reply; }
    } catch (e) {}
  }
  if (/\b(you never told me|we never agreed|i didn't agree|forgot|not my turn|bought|spent)\b/i.test(textSnippet)) {
    const fb = "Hey guys, quick memory check—let's check your Vault & Partnership Agreement to see what you both wrote down about this.";
    if (speakAloud) speakAuditoryGuidance(fb); return fb;
  }
  return null;
}

function presentSessionReviewChecklist(rawText, violationNote) {
  const sentences = rawText.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 8);
  pendingReviewBullets = sentences.map(s => ({ text: s, autoChecked: VAULT_TRIGGER_KEYWORDS.test(s) }));
  if (!pendingReviewBullets.length) return;
  const card = document.getElementById("sessionReviewCard"), list = document.getElementById("extractedBulletsList");
  card.style.display = "block";
  list.innerHTML = (violationNote ? '<div style="background:rgba(251,191,36,0.12);border-left:3px solid var(--gold);padding:8px;margin-bottom:8px;font-size:0.82rem;color:var(--gold);">⚖️ <strong>Agreement/Memory Guard:</strong> ' + escapeHtml(violationNote) + '</div>' : '') +
    pendingReviewBullets.map((b, idx) => '<label class="list-row" style="cursor:pointer;"><span style="font-size:0.83rem;">• ' + escapeHtml(b.text) + (b.autoChecked ? ' <span class="badge badge-z1">Key Commitment</span>' : '') + '</span><input type="checkbox" class="review-bullet-chk" data-idx="' + idx + '" ' + (b.autoChecked ? 'checked' : '') + ' style="width:18px;height:18px;" /></label>').join("");
}

function commitCheckedBullets(destination) {
  if (destination === "vault" && appData.vaultEnabled === false) return alert("Vault is turned OFF for privacy.");
  const checked = Array.from(document.querySelectorAll(".review-bullet-chk:checked"));
  if (!checked.length) return alert("Check at least one bullet point to save.");
  const sec = document.getElementById("reviewTargetSection").value;
  checked.forEach(cb => {
    const txt = pendingReviewBullets[Number(cb.dataset.idx)].text;
    if (destination === "agreement") { if (!appData.partnershipAgreement[sec]) appData.partnershipAgreement[sec] = []; appData.partnershipAgreement[sec].push(txt); }
    else appData.vaultEntries.unshift({ id: Date.now() + Math.random(), speaker: "Both Agreed", quote: txt, tag: "Session Recap", date: new Date().toLocaleDateString() });
    appData.stats.vaultPins = (appData.stats.vaultPins || 0) + 1;
  });
  document.getElementById("sessionReviewCard").style.display = "none"; renderVaultAndAgreement(); saveAppData();
  awardCoins(10, destination === "agreement" ? "Added to Partnership Agreement!" : "Saved to Relationship Vault!");
}
async function runArgumentAnalyzer() {
  const raw = document.getElementById("argAnalyzerInput").value.trim(), out = document.getElementById("argAnalyzerOutput"), btn = document.getElementById("analyzeArgBtn");
  if (!raw) return alert("Paste or describe a conversation first.");
  btn.disabled = true; btn.textContent = "Analyzing..."; out.style.display = "block";
  appData.stats.counselorUses = (appData.stats.counselorUses || 0) + 1;
  const apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  let rendered = false;
  if (apiKey) {
    try {
      const res = await fetch(getGeminiEndpoint(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Analyze this disagreement neutrally: 1) Underlying needs, 2) Triggers, 3) Calm Do-Over phrasing.\n\nConversation:\n" + raw }] }] })
      });
      const data = await res.json(); const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (txt) { out.innerHTML = txt.replace(/\n/g, "<br>"); rendered = true; }
    } catch (e) {}
  }
  if (!rendered) {
    out.innerHTML = "<strong>1. Underlying Needs:</strong> Both partners want to feel heard and on the same team.<br><strong>2. Trigger Watch:</strong> Avoid global words like <em>\"always\"</em> or <em>\"never\"</em>.<br><strong>3. Calm Do-Over:</strong> <em>\"When [event] happened, I felt [emotion], and what would help me is [clear request].\"</em>";
  }
  const note = await checkTextAgainstVaultAndAgreement(raw, false);
  presentSessionReviewChecklist(raw, note);
  btn.disabled = false; btn.textContent = "Analyze Disagreement"; saveAppData();
}

let speechRec = null, isListeningLive = false, lastCoachSpokenAt = 0;
function speakAuditoryGuidance(msg) {
  const banner = document.getElementById("liveListenerAlertBanner");
  if (banner) { banner.textContent = "🕊️ Auditory Coach: \"" + msg + "\""; banner.style.display = "block"; }
  playTone(520, 0.15);
  if ("speechSynthesis" in window) { try { window.speechSynthesis.speak(new SpeechSynthesisUtterance(msg)); } catch (e) {} }
}
