import type { PackedModels } from "./read-models";
import baseUrl from "./models/base.json?url";
import coffeeUrl from "./models/food0.json?url";
import lunchUrl from "./models/food1.json?url";
import bubbleTeaUrl from "./models/food2.json?url";
import hotpotUrl from "./models/food3.json?url";

const FOOD_URLS = [coffeeUrl, lunchUrl, bubbleTeaUrl, hotpotUrl];

/** 0 coffee, 1 lunch, 2 bubble tea, 3 hotpot. */
export const mealAt = (hour: number) => (hour >= 5 && hour < 10 ? 0 : hour >= 10 && hour < 15 ? 1 : hour >= 15 && hour < 18 ? 2 : 3);

async function getModels(url: string): Promise<PackedModels> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
  return response.json();
}

export const loadTableModels = (meal: number) => Promise.all([getModels(baseUrl), getModels(FOOD_URLS[meal])]);
