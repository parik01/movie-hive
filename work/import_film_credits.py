"""Extract cast photographs and directors from The Movies Dataset credits.csv."""
import ast
import csv
import json
import sys
from pathlib import Path

work = Path(__file__).resolve().parent
ids = set()
for file in ("reference-metadata.json", "expansion-movies.json"):
    ids.update(int(row["id"]) for row in json.loads((work / "catalog-data" / file).read_text(encoding="utf-8")))
credits = {}
with open(sys.argv[1], encoding="utf-8", newline="") as source:
    for row in csv.DictReader(source):
        if not row["id"].isdigit() or int(row["id"]) not in ids:
            continue
        if "crew" in row:
            try:
                actors = ast.literal_eval(row["cast"])
                crew = ast.literal_eval(row["crew"])
            except (ValueError, SyntaxError):
                continue
            directors = [person for person in crew if person.get("job") == "Director" and person.get("name")]
            people = [person for person in actors[:8] + directors if person.get("name") and person.get("profile_path")]
            credits[row["id"]] = {
                "director": "|".join(dict.fromkeys(person["name"] for person in directors)),
                "cast": "|".join(person["name"] for person in actors[:4] if person.get("name")),
                "photos": {person["name"]: person["profile_path"] for person in people},
            }
        else:
            credits[row["id"]] = {"director": row["director"], "cast": "|".join(row["actor"].split("|")[:4])}
path = work / "catalog-data" / "film-credits.json"
path.write_text(json.dumps(credits, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("Imported credits:", len(credits))
