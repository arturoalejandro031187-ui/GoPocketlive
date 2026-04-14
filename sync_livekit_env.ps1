$vars = @{
    "LIVEKIT_API_KEY" = "gopocket-livekit"
    "LIVEKIT_API_SECRET" = "7SCiMk0Qb9EOoDeYIpsX1T3cvtUNRVmhrLKAf2Z5J84xu6wB"
    "LIVEKIT_URL" = "wss://livekit.gopocket.com.mx"
}

$envs = @("production")

foreach ($key in $vars.Keys) {
    # remove existing strictly if any
    cmd.exe /c "vercel env rm $key production -y"

    $value = $vars[$key]
    Set-Content -Path ".\temp_$key.txt" -Value $value -NoNewline
    
    foreach ($env in $envs) {
        Write-Host "Adding $key to $env"
        cmd.exe /c "type .\temp_$key.txt | vercel env add $key $env"
    }
    
    Remove-Item ".\temp_$key.txt"
}

Write-Host "Realizado."
