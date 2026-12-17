const library = db.getSiblingDB("library");
const {books, authors, users} = library;
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function result(label, value) {
  print(label + ": " + JSON.stringify(value));
}
const catalog = [
  ["Кобзар", "Тарас Шевченко", 1840, 240, "поезія", "Збірка віршів про Україну"],
  ["Лісова пісня", "Леся Українка", 1911, 120, "драма", "Драма про кохання і природу"],
  ["Захар Беркут", "Іван Франко", 1883, 176, "повість", "Історична повість про Карпати"],
  ["Тіні забутих предків", "Михайло Коцюбинський", 1911, 96, "повість", "Історія кохання в Карпатах"],
  ["Тигролови", "Іван Багряний", 1944, 304, "роман", "Пригоди і боротьба за свободу"],
  ["Конотопська відьма", "Григорій Квітка-Основ’яненко", 1837, 112, "повість", "Сатира й містика"],
  ["Камінний хрест", "Василь Стефаник", 1900, 48, "новела", "Історія еміграції"],
  ["Земля", "Ольга Кобилянська", 1902, 256, "повість", "Родина і селянське життя"],
  ["Вершники", "Юрій Яновський", 1935, 192, "роман", "Роман у новелах"],
  ["Місто", "Валер’ян Підмогильний", 1928, 304, "роман", "Студент і життя в Києві"]
];
const locations = [
  ["Київ", 30.5234, 50.4501], ["Львів", 24.0316, 49.8429],
  ["Івано-Франківськ", 24.7111, 48.9226]
];
const forms = new Map([
  ["карпати", "карпати"], ["карпатах", "карпати"], ["карпат", "карпати"], ["карпатами", "карпати"],
  ["вірш", "вірш"], ["віршів", "вірш"], ["вірші", "вірш"]
]);
function tokens(text) {
  return text.normalize("NFC").toLocaleLowerCase("uk").match(/[а-щьюяєіїґ]+(?:[’'][а-щьюяєіїґ]+)*/gu) ?? [];
}
function searchTerms(text) {
  return [...new Set(tokens(text).map(word => forms.get(word) ?? word))];
}
function makeBook(row, i) {
  const [title, name, year, pages, genre, description] = row;
  const [city, longitude, latitude] = locations[i % locations.length];
  return {
    _id: "b" + (i + 1), authorId: "a" + (i + 1), title,
    author: {name}, publicationYear: NumberInt(year), pages: NumberInt(pages),
    catalogNumber: "LIB-" + (100 + i), genres: [genre, "українська література"],
    description, available: i % 4 !== 1,
    branch: {city, location: {type: "Point", coordinates: [longitude, latitude]}},
    searchTerms: searchTerms(title + " " + description), version: NumberInt(1), history: []
  };
}
const schema = {bsonType: "object",
  required: ["title", "authorId", "publicationYear", "pages", "catalogNumber", "available", "version", "history"],
  properties: {
    title: {bsonType: "string", minLength: 1},
    authorId: {bsonType: "string"},
    publicationYear: {bsonType: "int", minimum: 1000, maximum: 2100},
    pages: {bsonType: "int", minimum: 1},
    catalogNumber: {bsonType: "string"},
    available: {bsonType: "bool"},
    version: {bsonType: "int", minimum: 1},
    history: {bsonType: "array"}
  }
};

print("=== Лабораторна робота № 6. MongoDB ===");
check(library.getCollectionNames().length === 0, "Для демонстрації потрібна порожня БД library.");
check(library.createCollection("books", {validator: {$jsonSchema: schema}}).ok === 1, "Валідація");
authors.insertMany(catalog.map((row, i) => ({
  _id: "a" + (i + 1), name: row[1], profile: {nationality: "українська"}, works: [row[0]]
})));
books.insertMany(catalog.map(makeBook));
users.insertMany(catalog.map((_, i) => ({
  _id: "u" + (i + 1), username: "reader" + (i + 1), contact: {email: "reader" + (i + 1) + "@example.test"},
  borrowedBooks: i % 4 === 0 ? ["b" + (i + 1)] : [], registeredAt: new Date("2025-01-01")
})));
const counts = [books, authors, users].map(collection => collection.countDocuments({}));
check(counts.every(count => count === 10), "Початкові дані");
result("Документів books/authors/users", counts);

const sample = makeBook(catalog[0], 90);
books.insertOne({...sample, temp: true});
books.insertMany([91, 92].map(i => ({...makeBook(catalog[0], i), temp: true})));
const read = books.find({available: true, pages: {$gt: 100}, temp: {$ne: true}}, {_id: 0, title: 1}).toArray();
const updated = books.updateMany({temp: true}, {$set: {available: false}}).matchedCount;
const deleted = books.deleteOne({_id: sample._id, temp: true, available: false}).deletedCount;
const remaining = books.deleteMany({temp: true, available: false}).deletedCount;
check(read.length && updated === 3 && deleted === 1 && remaining === 2, "CRUD");
result("CRUD", {read, updated, deleted, remaining});

books.createIndex({title: 1}, {name: "title_idx"});
books.createIndex({catalogNumber: 1}, {unique: true, name: "catalog_unique"});
books.createIndex({genres: 1}, {name: "genres_idx"});
books.createIndex({available: 1, publicationYear: -1}, {name: "available_year"});
books.createIndex({title: "text", description: "text", searchTerms: "text"}, {name: "search_text", default_language: "none"});
books.createIndex({"branch.location": "2dsphere"}, {name: "branch_geo"});
result("Індекси", books.getIndexes().map(index => index.name));

const bench = library.benchmark;
for (let offset = 0; offset < 20000; offset += 1000) {
  bench.insertMany(Array.from({length: 1000}, (_, i) => ({code: offset + i, title: "Книга " + (offset + i)})));
}
bench.createIndex({code: 1}, {name: "code_idx"});
function measure(hint) {
  const query = () => bench.find({code: 12345}).hint(hint).explain("executionStats");
  query();
  const samples = Array.from({length: 11}, () => query().executionStats);
  const ms = samples.map(stats => stats.executionTimeMillis).sort((a, b) => a - b);
  const {nReturned, totalDocsExamined, totalKeysExamined} = samples[0];
  return {medianMs: ms[5], nReturned, totalDocsExamined, totalKeysExamined};
}
const scan = measure({$natural: 1});
const indexed = measure("code_idx");
check(scan.nReturned === 1 && indexed.nReturned === 1 && indexed.totalDocsExamined < scan.totalDocsExamined, "Індекс");
result("Без індексу", scan);
result("З індексом", indexed);
bench.drop();

const complex = books.find({$and: [
  {available: true},
  {$or: [{genres: {$in: ["роман", "поезія"]}}, {title: {$regex: "^Тіні", $options: "i"}}]}
]}, {_id: 0, title: 1}).toArray();
check(complex.length > 0, "Складний пошук");
result("Складний пошук", complex);
const categories = books.aggregate([
  {$unwind: "$genres"},
  {$group: {_id: "$genres", count: {$sum: 1}, avgPages: {$avg: "$pages"}}},
  {$sort: {count: -1, _id: 1}}
]).toArray();
check(categories.some(row => row.count === 10), "Агрегація");
result("Жанри", categories);
const joined = books.aggregate([
  {$lookup: {from: "authors", localField: "authorId", foreignField: "_id", as: "details"}},
  {$unwind: "$details"}, {$project: {_id: 0, title: 1, author: "$details.name"}}
]).toArray();
check(joined.length === 10, "Lookup");
result("Lookup", joined.slice(0, 3));
library.createView("available_books", "books", [{$match: {available: true}}, {$project: {_id: 0, title: 1, publicationYear: 1}}]);
check(library.available_books.countDocuments({}) === 7, "View");
result("Доступних книг у представленні", library.available_books.countDocuments({}));
const compound = books.find({available: true}).sort({publicationYear: -1}).hint("available_year").explain("executionStats");
check(compound.executionStats.nReturned === 7, "Compound");
result("Ключів у складеному індексі", compound.executionStats.totalKeysExamined);

const literal = books.find({$text: {$search: "кохання"}}, {_id: 0, title: 1, score: {$meta: "textScore"}})
  .sort({score: {$meta: "textScore"}, title: 1}).toArray();
check(literal.length === 2, "Текстовий пошук");
result("Пошук за текстом", literal);
function ukrainianSearch(query) {
  return books.find({$text: {$search: searchTerms(query).join(" ")}}, {_id: 0, title: 1})
    .sort({title: 1}).toArray().map(book => book.title);
}
const inflected = ukrainianSearch("Карпатами");
check(inflected.length === 2 && JSON.stringify(inflected) === JSON.stringify(ukrainianSearch("Карпатах")), "Словоформи");
result("Пошук «Карпатами»", inflected);

let validationCode;
try {
  books.insertOne({...makeBook(catalog[0], 99), publicationYear: NumberInt(3000)});
} catch (error) {
  validationCode = error.code;
}
check(validationCode === 121, "Відхилення невалідного документа");
result("Код відмови JSON Schema", validationCode);
const nearby = books.find({"branch.location": {$near: {
  $geometry: {type: "Point", coordinates: locations[0].slice(1)}, $maxDistance: 5000
}}}, {_id: 0, title: 1, "branch.city": 1}).toArray();
check(nearby.length === 4 && nearby.every(book => book.branch.city === "Київ"), "Геопошук");
result("Книги до 5 км від центру Києва", nearby);

function changeAvailability(id, expectedVersion, available) {
  return books.updateOne({_id: id, version: NumberInt(expectedVersion)}, [{$set: {
    history: {$concatArrays: ["$history", [{version: "$version", available: "$available", archivedAt: "$$NOW"}]]},
    version: {$add: ["$version", NumberInt(1)]}, available
  }}]).matchedCount;
}
check(changeAvailability("b1", 1, false) === 1, "Версіонування");
check(changeAvailability("b1", 1, true) === 0, "Застаріла версія");
const versioned = books.findOne({_id: "b1"}, {title: 1, version: 1, available: 1, history: 1});
check(versioned.history.length === 1 && versioned.history[0].available === true, "Історія");
result("Журнал зміни доступності", versioned);
print("Усі перевірки MongoDB пройдено.");
