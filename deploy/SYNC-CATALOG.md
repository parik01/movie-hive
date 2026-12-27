# Синхронизация каталога VPS

Служба `movie-hive.service` на VPS использует `/home/codex/movie-hive-stage`, а Vercel — отдельный снимок. Обновление Vercel само по себе не обновляет сервер. Скрипт `deploy/sync-vps-catalog.sh` собирает проверенную ревизию в отдельной копии, сохраняет статические ассеты, проверяет каталог и модульные тесты; затем только с `--apply` переключает службу, проверяет локальное API и откатывает выпуск при ошибке. Резервная копия сохраняется. Комнаты игр сохраняются между перезапусками, если задан `MOVIE_HIVE_ROOMS_FILE` (см. `movie-hive.service`); пробные раунды голосования остаются в памяти. Скрипт требует уже настроенного SSH и sudo; не передавайте ключи или пароли в чат.

В авторизованном локальном клоне (Git Bash). Адрес сервера в репозитории не хранится: `export VPS=пользователь@адрес`.

```bash
git fetch origin dev/chatgpt
git archive --format=tar -o movie-hive-release.tar origin/dev/chatgpt work/original-app-d5acf468 work/catalog-data work/reference-adapter deploy/sync-vps-catalog.sh
scp movie-hive-release.tar "$VPS":/home/codex/movie-hive-release.tar
ssh "$VPS" 'mkdir -p /home/codex/movie-hive-sync && tar -xf /home/codex/movie-hive-release.tar -C /home/codex/movie-hive-sync deploy/sync-vps-catalog.sh && bash /home/codex/movie-hive-sync/deploy/sync-vps-catalog.sh /home/codex/movie-hive-release.tar --check'
```

После успешного preflight и проверки, что можно перезапустить службу:

```bash
ssh "$VPS" 'bash /home/codex/movie-hive-sync/deploy/sync-vps-catalog.sh /home/codex/movie-hive-release.tar --apply'
```

Проверить карточку и статус службы. Наличие записи каталога не означает наличие доступного видео у поставщика. Не изменяет Caddy, базу данных или файл секретов. Перед запуском проверьте доступное дисковое пространство: требуется отдельная копия текущего staging и сборка. Скрипт предназначен для доверенного архива из своего репозитория.

## Переход на собственный сервер

Раньше службу запускал `vite preview`: это режим просмотра сборки, а не рабочий сервер. Теперь `npm run build:server` собирает `dist-server/server.mjs`, а `deploy/movie-hive.service` запускает его. Старая служба продолжит работать, пока файл службы на сервере не заменят вручную:

1. Обновить код скриптом выше, он соберёт и новый сервер.
2. Сравнить `deploy/movie-hive.service` с действующим файлом, заменить его, выполнить `systemctl daemon-reload` и перезапустить службу.
3. Проверить `curl http://127.0.0.1:4189/healthz`, каталог и комнату на двоих.

Откат: вернуть прежний файл службы и перезапустить её.
