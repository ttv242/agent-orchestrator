import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, normalizeLocale, type Locale } from "./config";

export async function getRequestLocale(): Promise<Locale> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCALE_COOKIE)?.value;
    return normalizeLocale(raw || DEFAULT_LOCALE);
  } catch {
    return DEFAULT_LOCALE;
  }
}
