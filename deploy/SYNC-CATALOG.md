# Синхронизация каталога VPS

Служба `movie-hive.service` на VPS использует `/home/codex/movie-hive-stage`, а Vercel — отдельный снимок. Обновление Vercel само по себе не обновляет сервер. Скрипт `deploy/sync-vps-catalog.sh` собирает проверенную ревизию в отдельной копии, сохраняет статические ассеты, проверяет каталог и модульные тесты; затем только с `--apply` переключает службу, проверяет локальное API и откатывает выпуск при ошибке. Резервная копия сохраняется. Перезапуск службы может очистить временные комнаты и приглашения, хранящиеся в памяти. Скрипт требует уже настроенного SSH и sudo; не передавайте ключи или пароли в чат.

В авторизованном локальном клоне (Git Bash):

```bash
git fetch origin dev/chatgpt
git archive --format=tar -o movie-hive-release.tar origin/dev/chatgpt work/original-app-d5acf468 work/catalog-data work/reference-adapter deploy/sync-vps-catalog.sh
scp movie-hive-release.tar codex@48.102.181.54:/home/codex/movie-hive-release.tar
ssh codex@48.102.181.54 'mkdir -p /home/codex/movie-hive-sync && tar -xf /home/codex/movie-hive-release.tar -C /home/codex/movie-hive-sync deploy/sync-vps-catalog.sh && bash /home/codex/movie-hive-sync/deploy/sync-vps-catalog.sh /home/codex/movie-hive-release.tar --check'
```

После успешного preflight и проверки, что можно перезапустить службу:

```bash
ssh codex@48.102.181.54 'bash /home/codex/movie-hive-sync/deploy/sync-vps-catalog.sh /home/codex/movie-hive-release.tar --apply'
```

Проверить карточку и статус службы. Наличие записи каталога не означает наличие доступного видео у поставщика. Не изменяет Caddy, базу данных или файл секретов. Перед запуском проверьте доступное дисковое пространство: требуется отдельная копия текущего staging и сборка. Скрипт предназначен для доверенного архива из своего репозитория.
