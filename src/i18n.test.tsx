import { afterEach, beforeEach, expect, test } from "nsh/test";
import { Vpn } from "vanta-native";
import { getLocale, loadLocale, setLocale, t } from "./i18n";
import en from "./locales/en.json";
import id from "./locales/id.json";

const native = { ...Vpn };
let entries: Record<string, string>;
let nativeLocale: string;

beforeEach(() => {
  entries = {};
  nativeLocale = "en";
  Vpn.kvLoad = (prefix) => Object.fromEntries(Object.entries(entries).filter(([key]) => key.startsWith(prefix)));
  Vpn.kvSet = (key, value) => { if (value != null) entries[key] = value; };
  Vpn.setLocale = (lang) => { nativeLocale = lang; };
  loadLocale();
});

afterEach(() => {
  Object.assign(Vpn, native);
});

test("en.json and id.json have identical keys", () => {
  const enKeys = Object.keys(en).sort();
  const idKeys = Object.keys(id).sort();
  expect(idKeys).toEqual(enKeys);
  expect(enKeys.length).toBeGreaterThan(0);
});

test("t returns translations for the active locale and switches with setLocale", () => {
  expect(getLocale()).toBe("en");
  expect(t("master_password.wrong")).toBe(en["master_password.wrong"]);

  setLocale("id");
  expect(getLocale()).toBe("id");
  expect(t("master_password.wrong")).toBe(id["master_password.wrong"]);

  setLocale("en");
  expect(getLocale()).toBe("en");
  expect(t("master_password.wrong")).toBe(en["master_password.wrong"]);
});

test("t falls back to en when a key is missing in id, and to key when missing in both", () => {
  const dict = id as Record<string, string | undefined>;
  const key = "connection.not_found";
  const original = dict[key];

  setLocale("id");
  try {
    delete dict[key];
    expect(t(key)).toBe(en[key]);
  } finally {
    dict[key] = original;
  }

  expect(t("nonexistent.translation.key")).toBe("nonexistent.translation.key");
});

test("t interpolates params in a translation or fallback key", () => {
  expect(t("Hello {name}, code {code}", { name: "Vanta", code: 42 })).toBe("Hello Vanta, code 42");
});

test("loads the persisted locale and updates the VPN message language", () => {
  setLocale("id");
  expect(entries["ui.locale"]).toBe("id");
  expect(entries["vanta-lang"]).toBe("id");
  expect(nativeLocale).toBe("id");
  entries["ui.locale"] = "en";
  loadLocale();
  expect(getLocale()).toBe("en");
  expect(nativeLocale).toBe("en");
  delete entries["ui.locale"];
  loadLocale();
  expect(getLocale()).toBe("id");
});
