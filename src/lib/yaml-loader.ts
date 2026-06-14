import { readFile } from "node:fs/promises";
import yaml from "js-yaml";

export async function loadYaml<T = unknown>(filePath: string): Promise<T> {
  const raw = await readFile(filePath, "utf8");
  return yaml.load(raw) as T;
}

export async function tryLoadYaml<T = unknown>(filePath: string): Promise<T | null> {
  try {
    return await loadYaml<T>(filePath);
  } catch {
    return null;
  }
}
