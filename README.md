# Лабораторна робота № 6 — MongoDB

Виконав Юрдамян Артур, група ІПЗ-33.

[Звіт](lab06-report.md) · [Скрипт mongosh](lab06.js) · [Резервне копіювання](backup.ps1)

## Запуск у Windows

1. Встановіть [MongoDB Community Server](https://www.mongodb.com/try/download/community), [mongosh](https://www.mongodb.com/try/download/shell), [Compass](https://www.mongodb.com/try/download/compass) і [Database Tools](https://www.mongodb.com/try/download/database-tools). Додайте `mongosh` і `mongodump` до PATH.
2. Запустіть локальну службу MongoDB. Відкрийте PowerShell у розпакованій папці лабораторної.
3. Запустіть команду нижче на навчальному сервері з порожньою БД `library`. Скрипт перевіряє це перед вставкою. Для нового прогону використайте окремий екземпляр із новим каталогом даних.

```powershell
mongosh "mongodb://127.0.0.1:27017" --norc --quiet --file lab06.js
```

4. Для перегляду в Compass введіть той самий URI в **New Connection**. База `library` з'являється після запуску скрипту.
5. Для резервної копії виконайте команду нижче. Архів створюється в `backups/`.

```powershell
.\backup.ps1
```

За потреби передайте скрипту `-Uri` та `-MongoDump` із повним шляхом до утиліти. Перевірити відновлення в окремій порожній БД можна так:

```powershell
$archive = Get-ChildItem .\backups\*.archive.gz | Sort-Object LastWriteTime -Descending | Select-Object -First 1
mongorestore --gzip "--archive=$($archive.FullName)" '--nsInclude=library.*' '--nsFrom=library.*' '--nsTo=library_restored.*'
```

## Реплікація

Для локальної демонстрації запустіть три процеси `mongod` у трьох вікнах PowerShell. Створіть три окремі каталоги даних і виконайте відповідну команду в кожному вікні.

```powershell
mongod --dbpath ./node1 --port 27161 --bind_ip 127.0.0.1 --replSet lab06
mongod --dbpath ./node2 --port 27162 --bind_ip 127.0.0.1 --replSet lab06
mongod --dbpath ./node3 --port 27163 --bind_ip 127.0.0.1 --replSet lab06
```

Підключіться в четвертому вікні командою `mongosh "mongodb://localhost:27161/?directConnection=true"` та виконайте в оболонці MongoDB один раз:

```javascript
rs.initiate({
  _id: "lab06",
  members: [
    {_id: 0, host: "localhost:27161", priority: 2},
    {_id: 1, host: "localhost:27162"},
    {_id: 2, host: "localhost:27163"}
  ]
})
rs.status()
```

Після обрання PRIMARY поверніться в PowerShell і запустіть:

```powershell
$uri = 'mongodb://localhost:27161,localhost:27162,localhost:27163/?replicaSet=lab06'
mongosh $uri --norc --quiet --file lab06.js
.\backup.ps1 -Uri $uri
```
