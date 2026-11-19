"""Build offline catalog snapshots from the repository CSV and two downloaded JSON inputs."""

import argparse
from collections import Counter
import csv
from html import unescape
import json
from pathlib import Path
import re
import unicodedata

QUOTAS = {"movie": 6000, "tv": 2000, "cartoon": 1300, "anime": 700}
LEGACY_TV = {42: 1396, 43: 66732, 44: 70523, 45: 1429, 46: 13916, 47: 30991, 48: 94605}
UNIVERSE_MOVIES = (671, 12444, 259316, 338952, 338953, 559969)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def identity(title, year, media_type):
    normalized = unicodedata.normalize("NFKD", title.casefold())
    return ("".join(c for c in normalized if c.isalnum()), int(year), media_type)


def baseline(work):
    data = work / "catalog-data"
    metadata = {int(row["id"]): row for row in read(data / "reference-metadata.json")}
    curated = read(work / "reference-adapter/src/catalog.json")
    rows = []
    for film in curated:
        if film["kind"] != "movie":
            rows.append(dict(id=-100000-film["id"], title=film["title"], original_title=film["original"],
                             release_year=film["year"], kind=film["kind"], tmdb_type="tv"))
        elif film.get("tmdbId") in metadata:
            row = metadata[film["tmdbId"]]
            rows.append(dict(row, id=int(row["id"]), title=film["title"], original_title=row["title"],
                             kind="movie", tmdb_id=int(row["id"]), tmdb_type="movie"))
    ids = {row["id"] for row in rows}
    for identifier in UNIVERSE_MOVIES:
        if identifier not in ids and identifier in metadata:
            row = metadata[identifier]
            rows.append(dict(row, id=identifier, original_title=row["title"], kind="movie",
                             tmdb_id=identifier, tmdb_type="movie"))
    return rows


def movie_genres(raw):
    return re.findall(r"'name': '([^']+)'", raw)


def movie_kind(genres, language):
    if "Animation" not in genres:
        return "movie"
    return "anime" if language == "ja" else "cartoon"


def number(value):
    try:
        return float(value or 0)
    except ValueError:
        return 0


def candidates(movies, tvmaze, anime, labels):
    for row in sorted(movies, key=lambda x: (-number(x["vote_count"]), -number(x["popularity"]), int(x["id"]))):
        identifier = int(row["id"])
        genres = movie_genres(row["genres"])
        kind = movie_kind(genres, row["original_language"])
        if kind == "anime" or not genres:
            continue
        yield "movies", dict(
            id=identifier, tmdb_id=identifier, tmdb_type="movie", kind=kind,
            title=labels.get(str(identifier), {}).get("title") or row["title"], original_title=row["original_title"],
            release_year=int(row["release_date"][:4]), genres=", ".join(genres), cast="",
            poster_path=row["poster_path"], overview=row["overview"], tagline=row["tagline"],
            vote_average=number(row["vote_average"]), imdb_id=row["imdb_id"],
        ), (row["title"],)
    for row in sorted(tvmaze, key=lambda x: (-number(x.get("weight")), x["id"])):
        if row["type"] not in ("Scripted", "Animation") or not row["premiered"] or not row["image"]:
            continue
        animated = row["type"] == "Animation"
        if animated and row["language"] == "Japanese":
            continue
        genres = ["Animation"] if animated else []
        genres.extend("Science Fiction" if g == "Science-Fiction" else g for g in row["genres"])
        yield "tvmaze", dict(
            id=-1000000-row["id"], tmdb_type="tv", kind="cartoon" if animated else "tv",
            title=row["name"], original_title=row["name"], release_year=int(row["premiered"][:4]),
            genres=", ".join(genres), cast="", poster_url=row["image"]["medium"],
            overview=unescape(re.sub(r"<[^>]*>", "", row["summary"] or "")).strip(),
            vote_average=row["rating"]["average"] or "", imdb_id=row["externals"]["imdb"] or "",
        ), ()
    ranked = sorted(anime, key=lambda x: (-len(x["sources"]), -number(x.get("score", {}).get("median")), x["title"]))
    for row in ranked:
        if row["type"] not in ("TV", "MOVIE", "ONA") or row["status"] != "FINISHED":
            continue
        year = row["animeSeason"].get("year")
        mal = next((m for source in row["sources"] if (m := re.fullmatch(r"https://myanimelist.net/anime/(\d+)", source))), None)
        if not year or not mal or not row["picture"].startswith("https://") or "placeholder" in row["picture"]:
            continue
        if {"hentai", "pornography"} & set(row["tags"]):
            continue
        if row["type"] == "ONA" and row["episodes"] < 2:
            continue
        genres = [g for g in ("Action", "Adventure", "Comedy", "Drama", "Fantasy", "Horror", "Mystery", "Romance", "Thriller")
                  if g.casefold() in row["tags"]]
        yield "anime", dict(
            id=-2000000-int(mal[1]), tmdb_type="movie" if row["type"] == "MOVIE" else "tv",
            kind="anime", title=row["title"], original_title=row["title"], release_year=year,
            genres=", ".join(["Anime", *genres]), cast="", poster_url=row["picture"],
            vote_average=number(row.get("score", {}).get("median")) or "",
        ), row["synonyms"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tvmaze", type=Path)
    parser.add_argument("anime", type=Path)
    args = parser.parse_args()
    work = Path(__file__).resolve().parent
    data = work / "catalog-data"
    originals = baseline(work)
    with (data / "movies-metadata.csv").open(encoding="utf-8", newline="") as file:
        movies = [row for row in csv.DictReader(file)
                  if (row["id"] or "").isdigit() and re.match(r"^\d{4}-", row["release_date"] or "")
                  and row["title"] and row["original_title"] and row["poster_path"] and row["adult"] == "False"]
    language_by_id = {int(row["id"]): row["original_language"] for row in movies}
    overrides = {}
    for row in originals:
        identifier = row["id"]
        if identifier < 0:
            overrides[str(identifier)] = {"tmdb_id": LEGACY_TV[-100000-identifier], "tmdb_type": "tv"}
            if identifier == -100048:
                overrides[str(identifier)]["kind"] = "cartoon"
        else:
            language = language_by_id.get(identifier)
            if not language and row.get("production_countries") == "Japan":
                language = "ja"
            kind = movie_kind(row["genres"].split(", "), language)
            if kind != "movie":
                overrides[str(identifier)] = {"kind": kind}
        row.update(overrides.get(str(identifier), {}))

    totals = Counter(row["kind"] for row in originals)
    ids = {row["id"] for row in originals}
    imdb = {row["imdb_id"] for row in originals if row.get("imdb_id")}
    identities = {identity(row[key], row["release_year"], row["tmdb_type"])
                  for row in originals for key in ("original_title", "title")}
    identities.add(identity("Arcane", 2021, "tv"))
    snapshots = {name: [] for name in ("movies", "tvmaze", "anime")}
    # Prefer TV animation up to 350 records, then fill the rest of that category with animated films.
    pool = list(candidates(movies, read(args.tvmaze), read(args.anime)["data"],
                           read(data / "tmdb-russian-labels-v7.json")))
    pool.sort(key=lambda candidate: candidate[0] != "tvmaze")
    for source, row, aliases in pool:
        kind = row["kind"]
        if totals[kind] >= QUOTAS[kind] or (source == "tvmaze" and kind == "cartoon" and totals[kind] >= 350):
            continue
        identifier, imdb_id = row["id"], row.get("imdb_id")
        keys = {identity(title, row["release_year"], row["tmdb_type"])
                for title in (row["original_title"], row["title"], *aliases) if title}
        if identifier in ids or (imdb_id and imdb_id in imdb) or keys & identities:
            continue
        ids.add(identifier)
        if imdb_id:
            imdb.add(imdb_id)
        identities.update(keys)
        if source == "anime" and aliases:
            row["search_aliases"] = " | ".join(aliases[:12])
        snapshots[source].append(row)
        totals[kind] += 1

    if totals != QUOTAS:
        raise SystemExit(f"Insufficient data: {dict(totals)}")
    for name, rows in snapshots.items():
        with (data / f"expansion-{name}.json").open("w", encoding="utf-8", newline="\n") as file:
            file.write("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n]\n")
    (data / "expansion-existing.json").write_text(json.dumps(overrides, indent=2) + "\n", encoding="utf-8")
    print(dict(totals), {name: len(rows) for name, rows in snapshots.items()})


if __name__ == "__main__":
    main()
