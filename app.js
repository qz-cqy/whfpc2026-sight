"use strict";

const players = window.WHFPC_PLAYERS;
const groupButtons = [...document.querySelectorAll(".group-button")];
const schoolFilter = document.querySelector("#school-filter");
const nameFilter = document.querySelector("#name-filter");
const rowsElement = document.querySelector("#player-rows");
const countElement = document.querySelector("#result-count");
const emptyElement = document.querySelector("#no-results");
const tableScroll = document.querySelector("#table-scroll");
const medalOrder = { "金牌": 0, "银牌": 1, "铜牌": 2 };
const groupLabels = { "OIer新生组": "OIer 新生组", "非OIer新生组": "非 OIer 新生组" };
const collator = new Intl.Collator("zh-CN");
let selectedGroup = "all";

function groupMatches(player, group) {
  if (group === "all") return true;
  if (group === "official") return player.group !== "打星组";
  return player.group === group;
}

function awardScore(awards) {
  const counts = [0, 0, 0];
  let bestRank = Infinity;
  for (const award of awards) {
    counts[medalOrder[award.medal]]++;
    bestRank = Math.min(bestRank, award.rank);
  }
  return [...counts, bestRank];
}

function compareScore(first, second) {
  // Medal counts: gold, silver, bronze descending; best rank ascending.
  for (let index = 0; index < 3; index++) {
    if (first[index] !== second[index]) return second[index] - first[index];
  }
  if (first[3] === second[3]) return 0;
  return first[3] - second[3];
}

function comparePlayers(first, second) {
  const xcpc = compareScore(first.xcpcScore, second.xcpcScore);
  if (xcpc) return xcpc;
  const noi = compareScore(first.noiScore, second.noiScore);
  if (noi) return noi;
  return first.id - second.id;
}

function cell(text, label, className = "") {
  const td = document.createElement("td");
  td.dataset.label = label;
  td.className = className;
  td.textContent = text;
  return td;
}

function awardCell(awards, category) {
  const td = document.createElement("td");
  td.className = "awards-cell";
  td.dataset.label = `${category} 获奖记录`;
  if (!awards.length) {
    const empty = document.createElement("span");
    empty.className = "no-awards";
    empty.textContent = "—";
    td.append(empty);
    return td;
  }

  const table = document.createElement("table");
  table.className = "award-table";
  table.classList.add(category === "XCPC" ? "award-table-xcpc" : "award-table-noi");
  table.setAttribute("aria-label", `${category} 获奖记录`);
  const thead = document.createElement("thead");
  const heading = document.createElement("tr");
  const headings = ["名称", category === "XCPC" ? "队名" : "学校", "年份", "奖项", "排名"];
  for (const label of headings) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = label;
    heading.append(th);
  }
  thead.append(heading);
  const tbody = document.createElement("tbody");
  const sorted = [...awards].sort((a, b) =>
    medalOrder[a.medal] - medalOrder[b.medal] || a.rank - b.rank || b.year - a.year
  );
  for (const award of sorted) {
    const tr = document.createElement("tr");
    const name = document.createElement("td");
    name.textContent = award.name;
    name.className = "award-name";
    const year = document.createElement("td");
    year.textContent = award.year;
    const medal = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = `medal medal-${medalOrder[award.medal]}`;
    badge.textContent = award.medal;
    medal.append(badge);
    const rank = document.createElement("td");
    rank.textContent = award.rank;
    rank.className = "rank";
    const detailCell = document.createElement("td");
    const detail = document.createElement("span");
    detail.className = "award-detail";
    detail.textContent = category === "XCPC" ? award.team : award.school;
    detail.title = detail.textContent;
    detailCell.append(detail);
    tr.append(name, detailCell, year, medal, rank);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  td.append(table);
  return td;
}

function render() {
  const school = schoolFilter.value;
  const search = nameFilter.value.trim().toLocaleLowerCase();
  const filtered = players.filter(player =>
    groupMatches(player, selectedGroup) &&
    (!school || player.school === school) &&
    (!search || player.name.toLocaleLowerCase().includes(search))
  );
  const fragment = document.createDocumentFragment();
  for (const player of filtered) {
    const tr = document.createElement("tr");
    const group = cell(player.group, "组别", "group-cell");
    const groupTag = document.createElement("span");
    groupTag.className = "group-tag";
    groupTag.dataset.group = player.group;
    groupTag.textContent = groupLabels[player.group] ?? player.group;
    group.replaceChildren(groupTag);
    const schoolCell = cell(player.school, "学校", "school-cell");
    const nameCell = cell(player.name, "姓名", "name-cell");
    if (player.group === "打星组") {
      const star = document.createElement("span");
      star.className = "name-star";
      star.textContent = "⭐";
      star.setAttribute("aria-label", "打星");
      nameCell.append(" ", star);
    }
    tr.append(group, schoolCell, nameCell, awardCell(player.xcpc, "XCPC"), awardCell(player.noi, "NOI"));
    fragment.append(tr);
  }
  rowsElement.replaceChildren(fragment);
  countElement.textContent = filtered.length.toLocaleString("zh-CN");
  emptyElement.hidden = filtered.length !== 0;
  tableScroll.hidden = filtered.length === 0;
}

function updateSchoolOptions() {
  const previous = schoolFilter.value;
  const schools = [...new Set(players.filter(p => groupMatches(p, selectedGroup)).map(p => p.school))].sort(collator.compare);
  schoolFilter.replaceChildren(new Option("全部学校", ""), ...schools.map(school => new Option(school, school)));
  schoolFilter.value = schools.includes(previous) ? previous : "";
}

function chooseGroup(group) {
  selectedGroup = group;
  for (const button of groupButtons) {
    const active = button.dataset.group === group;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  updateSchoolOptions();
  render();
}

if (!Array.isArray(players)) {
  rowsElement.innerHTML = '<tr><td colspan="5" class="loading-state">数据加载失败，请确认 data/players.js 存在。</td></tr>';
} else {
  for (const player of players) {
    player.xcpcScore = awardScore(player.xcpc);
    player.noiScore = awardScore(player.noi);
  }
  players.sort(comparePlayers);
  for (const button of groupButtons) {
    const count = players.filter(player => groupMatches(player, button.dataset.group)).length;
    button.querySelector("span").textContent = count;
    button.addEventListener("click", () => chooseGroup(button.dataset.group));
  }
  schoolFilter.addEventListener("change", render);
  nameFilter.addEventListener("input", render);
  document.querySelector("#reset-filters").addEventListener("click", () => {
    nameFilter.value = "";
    schoolFilter.value = "";
    chooseGroup("all");
  });
  updateSchoolOptions();
  render();
}
