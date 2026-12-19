# Папка `certificates/`

Здесь лежат файлы подарочных сертификатов для скачивания по кнопке
«Забрать подарок» в модалке дня.

## Как это подключается

В `data.js` внутри `gift` у дня с `type: 'certificate'` задаются два
необязательных поля:

```js
certificateUrl: './certificates/day20-certificate.pdf',
downloadName: 'sertifikat-pretty-woman-20-dekabrya.pdf'
```

- `certificateUrl` — путь к файлу относительно `index.html`;
- `downloadName` — имя, под которым файл сохранится у пользователя
  (если не указать, берётся имя из `certificateUrl`).

## Сейчас подключён

- `day20-certificate.pdf` → день 20 (Массаж лица, Pretty Woman Beauty Studio),
  скачивается как `sertifikat-pretty-woman-20-dekabrya.pdf`.

> ⚠️ Сейчас в папке лежит только этот README — сам файл `day20-certificate.pdf`
> нужно положить сюда вручную. Если файла по указанному пути нет, браузер
> покажет ошибку загрузки (скачивание не сработает).

## Бесплатный локальный сервер и GitHub Pages

Страница работает и просто открытием `index.html` с диска. Если вы запускаете
локальный сервер, он должен отдавать и `index.html`, и папку `certificates/`
(обычный `python -m http.server` в корне проекта подходит).

Если на сайте стоит свой файрвол/прокси, убедитесь, что PDF-файлы не
блокируются.
