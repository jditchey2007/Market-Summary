{
const $ = id => document.getElementById(id);
const area = chrome.storage.local;
area.get("settings").then(({ settings: s = {} }) => {
  $("repo").value = s.repo || DEFAULT_REPO;
  $("branch").value = s.branch || "main";
  $("path").value = s.path || "data/brief.json";
  $("token").value = s.token || "";
  $("watch").value = (s.watch || []).join(", ");
});
$("save").addEventListener("click", async () => {
  const repo = $("repo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$|\/$/g, "");
  if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) { $("msg").textContent = "Use the form owner/name."; return; }
  const watch = [...new Set($("watch").value.toUpperCase().split(/[\s,]+/).filter(Boolean))].slice(0, 40);
  await area.set({ settings: { repo, branch: $("branch").value.trim() || "main", path: $("path").value.trim() || "data/brief.json", token: $("token").value.trim(), watch } });
  await area.remove(["brief", "snap"]); // pick up the new source and tickers on the next tab
  $("msg").textContent = "Saved. Open a new tab to see it.";
});
}
