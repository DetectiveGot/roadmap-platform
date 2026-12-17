$line = Get-Content .env | Where-Object { $_ -like 'TEST_DATABASE_URL=*' }

if (-not $line) {
    throw "TEST_DATABASE_URL is missing from .env"
}

$env:TEST_DATABASE_URL = ($line -split '=', 2)[1]

go test -v -count=1 ./...

exit $LASTEXITCODE