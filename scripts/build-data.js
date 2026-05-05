const fs = require("fs");
const path = require("path");

const sourceDir =
  "/Users/jacquelinelapacek/Documents/USF_AIBA/Spring 2026/Data Visualization/Term Project/Happiness_dataset";

const files = [
  {
    year: 2015,
    file: "2015.csv",
    country: "Country",
    score: "Happiness Score",
    gdp: "Economy (GDP per Capita)",
    social: "Family",
  },
  {
    year: 2016,
    file: "2016.csv",
    country: "Country",
    score: "Happiness Score",
    gdp: "Economy (GDP per Capita)",
    social: "Family",
  },
  {
    year: 2017,
    file: "2017.csv",
    country: "Country",
    score: "Happiness.Score",
    gdp: "Economy..GDP.per.Capita.",
    social: "Family",
  },
  {
    year: 2018,
    file: "2018.csv",
    country: "Country or region",
    score: "Score",
    gdp: "GDP per capita",
    social: "Social support",
  },
  {
    year: 2019,
    file: "2019.csv",
    country: "Country or region",
    score: "Score",
    gdp: "GDP per capita",
    social: "Social support",
  },
];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(value);
      value = "";
    } else if (char === "\n") {
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else if (char !== "\r") {
      value += char;
    }
  }

  if (value.length || row.length) {
    row.push(value);
    rows.push(row);
  }

  const header = rows.shift();
  return rows
    .filter((items) => items.some(Boolean))
    .map((items) =>
      Object.fromEntries(header.map((name, index) => [name, items[index] ?? ""])),
    );
}

const data = files.flatMap(({ year, file, country, score, gdp, social }) => {
  const csv = fs.readFileSync(path.join(sourceDir, file), "utf8");
  return parseCsv(csv)
    .map((row) => ({
      country: row[country],
      year,
      score: Number(row[score]),
      gdp: Number(row[gdp]),
      social: Number(row[social]),
    }))
    .filter(
      (row) =>
        row.country &&
        Number.isFinite(row.score) &&
        Number.isFinite(row.gdp) &&
        Number.isFinite(row.social),
    );
});

fs.writeFileSync(
  path.join(__dirname, "..", "data.js"),
  `window.HAPPINESS_DATA = ${JSON.stringify(data)};\n`,
);
