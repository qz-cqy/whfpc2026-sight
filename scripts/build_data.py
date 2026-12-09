"""Build the static site's data from the reviewed roster and award matches."""

import csv
import json
from collections import Counter
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
FORECAST = SITE.parent
ROSTER = FORECAST / "选手列表" / "选手列表.csv"
AWARDS = FORECAST / "匹配结果" / "简化版获奖匹配.csv"
DETAILS = FORECAST / "匹配结果" / "匹配明细.csv"
OUTPUT = SITE / "data" / "players.json"
SCRIPT_OUTPUT = SITE / "data" / "players.js"
STAR_SCHOOLS = {"新洲一中"}
NOI_RANKED = FORECAST / "获奖信息" / "OI" / "NOI" / "awards_ranked.csv"


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def main() -> None:
    roster = read_csv(ROSTER)
    awards = read_csv(AWARDS)
    details = read_csv(DETAILS)
    if len(roster) != 407:
        raise ValueError(f"Unexpected roster size: {len(roster)}")
    if len(awards) != 55 or len(details) != len(awards):
        raise ValueError(f"Unexpected award count: simple={len(awards)}, details={len(details)}")

    players = []
    by_identity = {}
    for number, row in enumerate(roster, 1):
        key = (row["学校"], row["姓名"])
        if key in by_identity:
            raise ValueError(f"Ambiguous roster identity: {key}")
        player = {
            "id": number,
            "group": "打星组" if row["学校"] in STAR_SCHOOLS else row["组别"],
            "school": row["学校"],
            "name": row["姓名"].replace(".", "·"),
            "xcpc": [],
            "noi": [],
        }
        players.append(player)
        by_identity[key] = player

    for row, detail in zip(awards, details, strict=True):
        expected = {
            "组别": detail["组别"], "学校": detail["选手学校"],
            "姓名": detail["选手姓名"], "赛事类别": detail["赛事类别"],
            "获奖年份": detail["获奖年份"], "奖项": detail["奖项"],
            "排名": detail["排名"],
        }
        if any(row[field] != value for field, value in expected.items()):
            raise ValueError(f"Simple and detailed award rows do not align: {row}")
        key = (row["学校"], row["姓名"])
        if key not in by_identity:
            raise ValueError(f"Award recipient absent from roster: {key}")
        player = by_identity[key]
        if row["组别"] != player["group"]:
            raise ValueError(f"Group mismatch: {key}")
        category = row["赛事类别"]
        if category not in ("NOI", "XCPC"):
            raise ValueError(f"Unexpected category: {category}")
        if row["奖项"] not in ("金牌", "银牌", "铜牌"):
            raise ValueError(f"Unexpected medal: {row['奖项']}")
        if not row["排名"].isdigit() or not row["获奖年份"].isdigit():
            raise ValueError(f"Invalid rank or year: {row}")
        award = {
            "name": row["赛事名称"],
            "year": int(row["获奖年份"]),
            "medal": row["奖项"],
            "rank": int(row["排名"]),
        }
        if category == "XCPC":
            if not detail["队伍名称"]:
                raise ValueError(f"Missing XCPC team name: {row}")
            award["team"] = detail["队伍名称"]
        else:
            if not detail["获奖时学校"]:
                raise ValueError(f"Missing NOI school: {row}")
            award["school"] = detail["获奖时学校"]
        player[category.lower()].append(award)

    # Manually confirmed participant absent from the original roster.
    key = ("武汉大学", "林浩")
    if key in by_identity:
        raise ValueError(f"Additional participant already exists in roster: {key}")
    noi_rows = [
        row for row in read_csv(NOI_RANKED)
        if row["year"] == "2023" and row["name"] == "林浩"
        and row["school"] == "海南省文昌中学"
    ]
    if len(noi_rows) != 1 or noi_rows[0]["medal"] != "bronze" or not noi_rows[0]["rank"].isdigit():
        raise ValueError("Expected one ranked NOI 2023 bronze record for 林浩 at 海南省文昌中学")
    source = noi_rows[0]
    players.append({
        "id": len(players) + 1,
        "group": "老生组",
        "school": key[0],
        "name": key[1],
        "xcpc": [],
        "noi": [{
            "name": "NOI 2023",
            "year": int(source["year"]),
            "medal": "铜牌",
            "rank": int(source["rank"]),
            "school": source["school"],
        }],
    })

    if Counter(p["group"] for p in players) != {
        "OIer新生组": 101, "非OIer新生组": 258, "老生组": 25, "打星组": 24,
    }:
        raise ValueError("Roster group counts differ from the reviewed version")
    OUTPUT.parent.mkdir(exist_ok=True)
    payload = json.dumps(players, ensure_ascii=False, separators=(",", ":"))
    OUTPUT.write_text(payload + "\n", encoding="utf-8")
    SCRIPT_OUTPUT.write_text("window.WHFPC_PLAYERS = " + payload + ";\n", encoding="utf-8")
    print(f"Wrote {len(players)} players and {len(awards) + 1} awards to data/")


if __name__ == "__main__":
    main()
