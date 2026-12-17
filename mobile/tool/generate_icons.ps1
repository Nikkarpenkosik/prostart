# Generates the PROSTART mobile app icon (1024 px), Android mipmaps and iOS AppIcon set
# from the site's apple-touch-icon.png. Run: powershell -ExecutionPolicy Bypass -File mobile/tool/generate_icons.ps1
param([string]$Source = (Join-Path $PSScriptRoot '..\..\assets\apple-touch-icon.png'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$base = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$iconsDir = Join-Path $base 'assets\icon'
New-Item -ItemType Directory -Force -Path $iconsDir | Out-Null

function Resize-Png([System.Drawing.Image]$img, [int]$w, [int]$h, [string]$path) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $ia = New-Object System.Drawing.Imaging.ImageAttributes
  $ia.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, $w, $h)), 0, 0, $img.Width, $img.Height, [System.Drawing.GraphicsUnit]::Pixel, $ia)
  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

$src = [System.Drawing.Image]::FromFile($Source)
Resize-Png $src 1024 1024 (Join-Path $iconsDir 'app_icon.png')
$src.Dispose()

$icon = [System.Drawing.Image]::FromFile((Join-Path $iconsDir 'app_icon.png'))

$android = @{ 'mdpi' = 48; 'hdpi' = 72; 'xhdpi' = 96; 'xxhdpi' = 144; 'xxxhdpi' = 192 }
foreach ($k in $android.Keys) {
  $p = Join-Path $base "android\app\src\main\res\mipmap-$k"
  if (Test-Path $p) { Resize-Png $icon $android[$k] $android[$k] (Join-Path $p 'ic_launcher.png') }
}

$ios = Join-Path $base 'ios\Runner\Assets.xcassets\AppIcon.appiconset'
$json = Get-Content (Join-Path $ios 'Contents.json') -Raw | ConvertFrom-Json
foreach ($im in $json.images) {
  if ($im.filename) {
    $size = [double]($im.size -replace 'x.*', '')
    $scale = [int]($im.scale -replace 'x', '')
    $px = [int][math]::Round($size * $scale)
    Resize-Png $icon $px $px (Join-Path $ios $im.filename)
  }
}
$icon.Dispose()

$images = Join-Path $base 'assets\images'
New-Item -ItemType Directory -Force -Path $images | Out-Null
Copy-Item $Source (Join-Path $images 'brand_mark.png') -Force
Write-Output 'Icons generated.'
