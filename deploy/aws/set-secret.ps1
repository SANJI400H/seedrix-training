# Stores one server-only secret for Seedrix Learning in AWS SSM Parameter Store.
# Usage:  .\deploy\aws\set-secret.ps1 SUPABASE_SERVICE_ROLE_KEY
# You are prompted for the value; it is never shown on screen or saved in a file.
param([Parameter(Mandatory = $true)][string]$Name)
$secure = Read-Host "Value for $Name" -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
aws ssm put-parameter --profile seedrix --region ap-south-1 --name "/seedrix/prod/LEARNING_$Name" `
  --type SecureString --value $plain --overwrite | Out-Null
if ($?) { Write-Host "Saved /seedrix/prod/LEARNING_$Name. Re-run the 'Deploy to AWS' workflow to apply it." }
