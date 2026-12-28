import os
import sys
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

from db.data import read_dataset


def seed(directory):
    """Validate and upsert all 120 restaurants and 3,000 dishes into Neon JSONB tables."""
    restaurants, dishes = read_dataset(directory)
    restaurant_ids = {row["id"] for row in restaurants}
    dish_ids = {row["id"] for row in dishes}
    if (len(restaurants) != 120 or len(restaurant_ids) != 120
            or len(dishes) != 3000 or len(dish_ids) != 3000
            or not {row["restaurant_id"] for row in dishes} <= restaurant_ids):
        raise ValueError("Expected 120 unique restaurants and 3000 unique dishes with valid restaurant IDs")

    counts = []
    with psycopg.connect(os.environ["DATABASE_URL"]) as db, db.cursor() as cursor:
        for table, rows in (("catalog_restaurants", restaurants), ("catalog_dishes", dishes)):
            table = sql.Identifier(table)
            cursor.execute(sql.SQL("CREATE TABLE IF NOT EXISTS {} (id TEXT PRIMARY KEY, payload JSONB NOT NULL)")
                           .format(table))
            cursor.executemany(sql.SQL("INSERT INTO {} VALUES (%s, %s) ON CONFLICT (id) "
                                       "DO UPDATE SET payload = EXCLUDED.payload").format(table),
                               [(row["id"], Jsonb(row)) for row in rows])
            cursor.execute(sql.SQL("SELECT count(*) FROM {}").format(table))
            counts.append(cursor.fetchone()[0])
        if counts != [120, 3000]:
            raise ValueError(f"Unexpected catalog counts {counts}. Seed rolled back.")
    print(f"Neon catalog: {counts[0]} restaurants, {counts[1]} dishes")


if __name__ == "__main__":
    if len(sys.argv) != 2 or not os.getenv("DATABASE_URL"):
        sys.exit("Set DATABASE_URL and pass the path to the dataset directory.")
    try:
        seed(Path(sys.argv[1]))
    except psycopg.Error as error:
        sys.exit(f"Neon seed failed ({type(error).__name__}).")
