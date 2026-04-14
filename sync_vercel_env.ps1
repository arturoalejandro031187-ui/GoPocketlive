$vars = @{
    "NEXT_PUBLIC_SUPABASE_URL" = "https://xlnxdzocwgrzqoznmarc.supabase.co"
    "NEXT_PUBLIC_SUPABASE_ANON_KEY" = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.QUlvSqTyrF3xSsDvuU95WT0_t3DU8vaG-cQG2l1yAdg"
    "SUPABASE_URL" = "https://xlnxdzocwgrzqoznmarc.supabase.co"
    "SUPABASE_SERVICE_ROLE_KEY" = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2ODc4MjM2NywiZXhwIjoyMDg0MzU4MzY3fQ.ZJA4T-u9SaSFwgLwHOYXyravjB-lkhTIX2zwi17ahxY"
    "BRIDGE_SECRET" = "e73b4d8a1c9f2e56e0d3cb18f59a42167d8f92ce3b105d4a6f8b91c2e43f5a7d"
    "POCKETCASH_API_URL" = "https://www.pocketcash.com.mx"
}

$envs = @("production")

foreach ($key in $vars.Keys) {
    $value = $vars[$key]
    Set-Content -Path ".\temp_$key.txt" -Value $value -NoNewline
    
    foreach ($env in $envs) {
        Write-Host "Adding $key to $env"
        cmd.exe /c "type .\temp_$key.txt | vercel env add $key $env"
    }
    
    Remove-Item ".\temp_$key.txt"
}

Write-Host "Realizado."
