const value = v => { try { return JSON.parse(v); } catch { return v; } };

async function paint() {
  const cfg = await chrome.storage.sync.get(DEFAULTS);
  document.querySelectorAll("input").forEach(el => el.checked = cfg[el.id]);
  document.querySelectorAll(".seg button").forEach(b =>
    b.classList.toggle("on", value(b.dataset.v) === cfg[b.parentElement.dataset.k]));
}

document.addEventListener("click", e => {
  const b = e.target.closest(".seg button");
  if (b) chrome.storage.sync.set({ [b.parentElement.dataset.k]: value(b.dataset.v) });
});
document.addEventListener("change", e => chrome.storage.sync.set({ [e.target.id]: e.target.checked }));
async function paintStats() {
  const { stats = {}, sessions = [] } = await chrome.storage.local.get(["stats", "sessions"]);
  const days = [...Array(7)].map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return stats[d.toLocaleDateString("en-CA")] || {};
  });
  const time = s => s < 60 ? Math.round(s) + "s" : s < 3600 ? Math.floor(s / 60) + "m" : Math.floor(s / 3600) + "h " + Math.floor(s / 60 % 60) + "m";
  const sites = [["youtube", "Shorts"], ["instagram", "Reels"]];
  document.getElementById("sessions").innerHTML = sessions.map(x => {
    const when = new Date(x.start).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    return `<tr><td>${x.site === "youtube" ? "Shorts" : "Reels"} · ${when}</td><td>${x.count}</td><td>${time(x.seconds)}</td></tr>`;
  }).join("") || '<tr><td colspan="3">Nothing yet</td></tr>';
  document.getElementById("stats").innerHTML = sites.map(([k, name]) =>
    `<tr><td>${name}</td><td>${time(days[0][k] || 0)}</td><td>${time(days.reduce((n, d) => n + (d[k] || 0), 0))}</td></tr>`).join("");
}

chrome.storage.onChanged.addListener(() => { paint(); paintStats(); });
paintStats();
paint();
