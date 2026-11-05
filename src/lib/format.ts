export const money = (value: number) =>
  new Intl.NumberFormat("ru-KZ").format(value) + " ₸";
export const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(
    new Date(date + "T12:00:00"),
  );
export const isoDate = (offset = 0) => {
  return new Date(Date.now() + 5 * 3600000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
};
export const initials = (name: string) =>
  name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");
