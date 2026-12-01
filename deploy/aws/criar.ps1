<#
Cria na AWS um servidor EC2 que roda banco, API e tela (deploy/docker-compose.yml).

Cria: um grupo de seguranca (portas 80 e 443), um IP fixo (Elastic IP) e uma
instancia EC2. Nao abre SSH. Gera senhas aleatorias e as guarda em
-ArquivoSaida, que deve ficar FORA do repositorio. O arquivo tambem guarda os
identificadores usados por encerrar.ps1.

Exemplo:
  .\criar.ps1 -ArquivoSaida "$HOME\srag-aws.json"
#>
param(
    [Parameter(Mandatory)][string]$ArquivoSaida,
    [string]$Regiao = 'us-east-1',
    [string]$Tipo = 't3.small',
    [string]$Branch = 'main',
    [string]$GitUrl = 'https://github.com/gabriellyf12/painel-epidemiologico-srag',
    [int]$DiscoGb = 20,
    [switch]$SemSenhaWeb
)

$ErrorActionPreference = 'Stop'

function Invoke-Aws {
    # Executa a CLI; interrompe o script se ela falhar
    $saida = & aws.exe @args --region $Regiao
    if ($LASTEXITCODE -ne 0) { throw "Falha em: aws $($args -join ' ')" }
    return $saida
}

function NovaSenha([int]$tamanho = 24) {
    $letras = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    $bytes = New-Object byte[] $tamanho
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    -join ($bytes | ForEach-Object { $letras[$_ % $letras.Length] })
}

if (Test-Path -LiteralPath $ArquivoSaida) { throw "O arquivo $ArquivoSaida ja existe. Nada foi criado." }
if ($ArquivoSaida -like "$((Resolve-Path "$PSScriptRoot\..\..").Path)*") {
    throw 'Guarde o arquivo de saida fora do repositorio: ele contem senhas.'
}

$identidade = Invoke-Aws sts get-caller-identity --output json | ConvertFrom-Json
Write-Host "Conta: $($identidade.Account) | usuario: $($identidade.Arn.Split('/')[-1]) | regiao: $Regiao"

$ami = Invoke-Aws ssm get-parameter --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id --query Parameter.Value --output text
$vpc = Invoke-Aws ec2 describe-vpcs --filters 'Name=isDefault,Values=true' --query 'Vpcs[0].VpcId' --output text
if (-not $vpc -or $vpc -eq 'None') { throw 'Nao ha VPC padrao nesta regiao.' }

$registro = [ordered]@{ regiao = $Regiao; conta = $identidade.Account }
function Salvar { $registro | ConvertTo-Json | Set-Content -LiteralPath $ArquivoSaida -Encoding UTF8 }

try {
    $sufixo = Get-Date -Format 'yyyyMMddHHmm'
    $sg = Invoke-Aws ec2 create-security-group --group-name "srag-web-$sufixo" --description 'Painel SRAG: HTTP e HTTPS' --vpc-id $vpc --query GroupId --output text
    $registro.grupoSeguranca = $sg; Salvar
    Invoke-Aws ec2 authorize-security-group-ingress --group-id $sg --ip-permissions 'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]' 'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]' | Out-Null

    $ip = Invoke-Aws ec2 allocate-address --domain vpc --output json | ConvertFrom-Json
    $registro.ipFixoId = $ip.AllocationId; $registro.ip = $ip.PublicIp; Salvar

    $site = ($ip.PublicIp -replace '\.', '-') + '.sslip.io'
    $senhaWeb = if ($SemSenhaWeb) { '' } else { NovaSenha 16 }
    $senhas = [ordered]@{ bancoRoot = NovaSenha; bancoApp = NovaSenha; acessoWeb = $senhaWeb }

    $modelo = Get-Content -LiteralPath "$PSScriptRoot\user-data.sh" -Raw
    $dados = $modelo.Replace('@@GIT_URL@@', $GitUrl).Replace('@@GIT_BRANCH@@', $Branch).
        Replace('@@DB_ROOT_PASSWORD@@', $senhas.bancoRoot).Replace('@@APP_DB_PASSWORD@@', $senhas.bancoApp).
        Replace('@@SITE_ADDRESS@@', $site).Replace('@@WEB_PASSWORD@@', $senhas.acessoWeb)
    # O cloud-init exige finais de linha do Linux
    $dados = $dados -replace "`r`n", "`n"
    $arquivoUserData = Join-Path ([IO.Path]::GetTempPath()) "srag-user-data-$sufixo.sh"
    [IO.File]::WriteAllText($arquivoUserData, $dados, (New-Object Text.UTF8Encoding($false)))

    try {
        $id = Invoke-Aws ec2 run-instances --image-id $ami --instance-type $Tipo --security-group-ids $sg `
            --block-device-mappings "DeviceName=/dev/sda1,Ebs={VolumeSize=$DiscoGb,VolumeType=gp3,DeleteOnTermination=true}" `
            --metadata-options 'HttpTokens=required,HttpEndpoint=enabled' `
            --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=srag-painel}]' `
            --user-data "file://$arquivoUserData" --query 'Instances[0].InstanceId' --output text
    }
    finally { Remove-Item -LiteralPath $arquivoUserData -Force -ErrorAction SilentlyContinue }

    $registro.instancia = $id; $registro.tipo = $Tipo; $registro.url = "https://$site"; $registro.senhas = $senhas; Salvar

    Invoke-Aws ec2 wait instance-running --instance-ids $id
    Invoke-Aws ec2 associate-address --instance-id $id --allocation-id $ip.AllocationId | Out-Null

    Write-Host ''
    Write-Host "Instancia $id criada. Endereco: https://$site"
    Write-Host 'A instalacao leva de 5 a 15 minutos. Para acompanhar:'
    Write-Host "  aws ec2 get-console-output --instance-id $id --latest --output text --region $Regiao"
    Write-Host "Identificadores e senhas: $ArquivoSaida (nao compartilhe este arquivo)"
}
catch {
    Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "O que ja foi criado esta em $ArquivoSaida. Use encerrar.ps1 para limpar." -ForegroundColor Yellow
    throw
}
