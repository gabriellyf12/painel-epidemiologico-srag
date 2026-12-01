<#
Apaga tudo o que criar.ps1 criou: instancia, disco, IP fixo e grupo de seguranca.
Os dados do banco ficam no disco da instancia e sao apagados junto com ela.

Exemplo:
  .\encerrar.ps1 -ArquivoSaida "$HOME\srag-aws.json"
#>
param([Parameter(Mandatory)][string]$ArquivoSaida)

$ErrorActionPreference = 'Stop'
$r = Get-Content -LiteralPath $ArquivoSaida -Raw | ConvertFrom-Json
$regiao = $r.regiao

function Invoke-Aws {
    $saida = & aws.exe @args --region $regiao
    if ($LASTEXITCODE -ne 0) { throw "Falha em: aws $($args -join ' ')" }
    return $saida
}

if ($r.instancia) {
    Write-Host "Encerrando a instancia $($r.instancia)..."
    Invoke-Aws ec2 terminate-instances --instance-ids $r.instancia | Out-Null
    Invoke-Aws ec2 wait instance-terminated --instance-ids $r.instancia
}
if ($r.ipFixoId) {
    Write-Host "Liberando o IP fixo $($r.ip)..."
    Invoke-Aws ec2 release-address --allocation-id $r.ipFixoId
}
if ($r.grupoSeguranca) {
    Write-Host "Apagando o grupo de seguranca $($r.grupoSeguranca)..."
    for ($i = 1; $i -le 12; $i++) {
        & aws ec2 delete-security-group --group-id $r.grupoSeguranca --region $regiao 2>$null
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Seconds 10
    }
    if ($LASTEXITCODE -ne 0) { Write-Host 'Nao foi possivel apagar o grupo de seguranca; tente de novo em instantes.' -ForegroundColor Yellow }
}
Write-Host 'Concluido. Confira no console da AWS se nao sobrou nada. O arquivo de saida continua no seu computador; apague-o se quiser.'
