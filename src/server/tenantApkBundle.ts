import sharp from 'sharp';
import QRCode from 'qrcode';
import type { TenantRecord } from '../shared/tenants.js';
import {
  buildAssetLinksEntries,
  buildSafeApkDownloadFilename,
  buildTenantAppIconSvg,
  buildTenantWebManifest,
  buildTwaManifestJson,
  escapeXml,
  resolveDefaultTenantApkConfig,
  sanitizeApkSlug,
  type TenantAndroidAppConfig,
  type TenantApkBuildRecord,
} from '../shared/tenantApk.js';
import { buildZipBuffer, type ZipEntryInput } from './zipBuilder.js';

export async function renderTenantInstallQrSvg(installUrl: string): Promise<string> {
  return QRCode.toString(installUrl, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

function escapeJavaString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n');
}

function escapeBatchValue(value: string): string {
  return value.replace(/[%^&|<>"]/g, '');
}

function escapeYamlDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, ' ');
}

export async function renderTenantAppIconPng(options: {
  companyName: string;
  themeColor: string;
  backgroundColor?: string;
  size: number;
  maskable?: boolean;
}): Promise<Buffer> {
  const safeSize = Math.max(48, Math.min(1024, Math.round(options.size)));
  const svg = buildTenantAppIconSvg({
    companyName: options.companyName,
    themeColor: options.themeColor,
    backgroundColor: options.backgroundColor,
    maskable: options.maskable,
    size: safeSize,
  });
  return sharp(Buffer.from(svg, 'utf-8'))
    .resize(safeSize, safeSize, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

function buildMainActivityJava(config: TenantAndroidAppConfig, startUrl: string, host: string): string {
  const pkg = config.packageId;
  const safeStartUrl = escapeJavaString(startUrl);
  const safeHost = escapeJavaString(host.toLowerCase());

  return `package ${pkg};

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.FrameLayout;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    private static final String START_URL = "${safeStartUrl}";
    private static final String ALLOWED_HOST = "${safeHost}";

    private WebView webView;
    private ProgressBar progressBar;
    private ValueCallback<Uri[]> filePathCallback;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
        registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (filePathCallback == null) return;
            Uri[] uris = WebChromeClient.FileChooserParams.parseResult(result.getResultCode(), result.getData());
            filePathCallback.onReceiveValue(uris);
            filePathCallback = null;
        });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("${escapeJavaString(config.backgroundColor)}"));

        webView = new WebView(this);
        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setLayoutParams(new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, 8
        ));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportMultipleWindows(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null || uri.getScheme() == null) return true;
                String scheme = uri.getScheme().toLowerCase();
                if ("javascript".equals(scheme) || "file".equals(scheme) || "content".equals(scheme)) {
                    return true;
                }
                if ("tel".equals(scheme) || "mailto".equals(scheme) || "whatsapp".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException ignored) {}
                    return true;
                }
                String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
                if (("https".equals(scheme) || "http".equals(scheme)) && host.equals(ALLOWED_HOST)) {
                    return false;
                }
                if ("https".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException ignored) {}
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progressBar.setProgress(newProgress);
                progressBar.setVisibility(newProgress < 100 ? View.VISIBLE : View.GONE);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                try {
                    fileChooserLauncher.launch(params.createIntent());
                } catch (ActivityNotFoundException e) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));
        root.addView(progressBar);
        setContentView(root);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
`;
}

function buildAndroidManifestXml(config: TenantAndroidAppConfig): string {
  const usesCleartext = config.serverUrl.startsWith('http://localhost') || config.serverUrl.startsWith('http://127.0.0.1');
  return `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.AppCompat.DayNight.NoActionBar"
        android:usesCleartextTraffic="${usesCleartext ? 'true' : 'false'}"
        android:networkSecurityConfig="@xml/network_security_config">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;
}

function buildNetworkSecurityConfigXml(host: string, allowLocalCleartext: boolean): string {
  if (!allowLocalCleartext) {
    return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
</network-security-config>
`;
  }
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">${escapeXml(host)}</domain>
        <domain includeSubdomains="false">10.0.2.2</domain>
    </domain-config>
</network-security-config>
`;
}

function buildAppGradle(config: TenantAndroidAppConfig): string {
  return `plugins {
    id 'com.android.application'
}

android {
    namespace '${escapeJavaString(config.packageId)}'
    compileSdk 34

    defaultConfig {
        applicationId '${escapeJavaString(config.packageId)}'
        minSdk 23
        targetSdk 34
        versionCode ${config.versionCode}
        versionName '${escapeJavaString(config.versionName)}'
    }

    buildTypes {
        release {
            minifyEnabled false
            shrinkResources false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
        debug {
            applicationIdSuffix ''
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation 'androidx.appcompat:appcompat:1.7.0'
    implementation 'androidx.activity:activity:1.9.3'
    implementation 'com.google.android.material:material:1.12.0'
}
`;
}

function buildRootGradle(): string {
  return `plugins {
    id 'com.android.application' version '8.5.2' apply false
}
`;
}

function buildSettingsGradle(appName: string): string {
  return `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = '${escapeJavaString(appName)}'
include ':app'
`;
}

function buildGitHubWorkflowYaml(slug: string, versionName: string): string {
  const safeSlug = sanitizeApkSlug(slug);
  const safeArtifact = escapeYamlDoubleQuoted(`${safeSlug}-equipe-v${versionName}-apk`);
  return `name: Compilar APK (${safeSlug})

on:
  workflow_dispatch:
  push:
    branches: [ main ]

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Baixar código do repositório
        uses: actions/checkout@v4

      - name: Configurar Java 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Configurar Android SDK
        uses: android-actions/setup-android@v3

      - name: Instalar Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.7'

      - name: Compilar APK Android
        working-directory: ./android
        run: gradle assembleDebug --no-daemon

      - name: Publicar arquivo .apk para download
        uses: actions/upload-artifact@v4
        with:
          name: "${safeArtifact}"
          path: android/app/build/outputs/apk/debug/*.apk
`;
}

function buildWindowsScript(slug: string, packageId: string): string {
  const safeSlug = escapeBatchValue(sanitizeApkSlug(slug));
  const safePkg = escapeBatchValue(packageId);
  return `@echo off
setlocal
chcp 65001 >nul
echo ======================================================
echo   Gerador de APK - ${safeSlug} (${safePkg})
echo ======================================================
echo.
where gradle >nul 2>&1
if %errorlevel%==0 (
  echo [1/2] Compilando projeto Android via Gradle...
  pushd android
  call gradle assembleDebug --no-daemon
  popd
  if exist "android\\app\\build\\outputs\\apk\\debug\\app-debug.apk" (
    copy /Y "android\\app\\build\\outputs\\apk\\debug\\app-debug.apk" "${safeSlug}-equipe.apk" >nul
    echo.
    echo Pronto! Arquivo gerado: ${safeSlug}-equipe.apk
    pause
    exit /b 0
  )
)

where npx >nul 2>&1
if %errorlevel%==0 (
  echo [Alternativa] Tentando empacotar via Bubblewrap TWA...
  call npx --yes @bubblewrap/cli build
  if exist "app-release-signed.apk" (
    copy /Y "app-release-signed.apk" "${safeSlug}-equipe.apk" >nul
    echo Pronto! Arquivo gerado: ${safeSlug}-equipe.apk
    pause
    exit /b 0
  )
)

echo Nao foi encontrado Gradle ou Android SDK neste computador.
echo Dica mais facil: suba esta pasta em um repositorio privado no GitHub e execute
echo a Action "Compilar APK (${safeSlug})" para baixar o .apk pronto sem instalar nada.
pause
`;
}

function buildUnixScript(slug: string, packageId: string): string {
  const safeSlug = sanitizeApkSlug(slug);
  return `#!/usr/bin/env bash
set -euo pipefail

echo "======================================================"
echo "  Gerador de APK - ${safeSlug} (${packageId})"
echo "======================================================"

if command -v gradle >/dev/null 2>&1; then
  echo "[1/1] Compilando projeto Android via Gradle..."
  (cd android && gradle assembleDebug --no-daemon)
  if [ -f "android/app/build/outputs/apk/debug/app-debug.apk" ]; then
    cp "android/app/build/outputs/apk/debug/app-debug.apk" "./${safeSlug}-equipe.apk"
    echo "Pronto! Arquivo gerado: ./${safeSlug}-equipe.apk"
    exit 0
  fi
fi

if command -v npx >/dev/null 2>&1; then
  echo "[Alternativa] Empacotando via Bubblewrap TWA..."
  npx --yes @bubblewrap/cli build
  if [ -f "app-release-signed.apk" ]; then
    cp "app-release-signed.apk" "./${safeSlug}-equipe.apk"
    echo "Pronto! Arquivo gerado: ./${safeSlug}-equipe.apk"
    exit 0
  fi
fi

echo "Gradle/Android SDK não encontrados nesta máquina."
echo "Alternativa sem instalar nada: envie esta pasta para um repositório no GitHub"
echo "e rode a Action 'Compilar APK (${safeSlug})' para baixar o arquivo .apk pronto."
exit 1
`;
}

function buildReadmeMd(
  tenant: Pick<TenantRecord, 'companyName' | 'slug'>,
  config: TenantAndroidAppConfig,
  startUrl: string,
  apkFilename: string,
): string {
  return `# Kit APK Android — ${config.appName}

Este pacote contém tudo pronto para distribuir o aplicativo de colaboradores da empresa **${tenant.companyName}** no Android com ícone, cores, nome e endereço inicial próprios.

- **Nome no celular:** ${config.appName} (${config.shortName})
- **Identificador (applicationId):** \`${config.packageId}\`
- **Versão:** \`${config.versionName}\` (código \`${config.versionCode}\`)
- **Endereço de abertura:** \`${startUrl}\`
- **Nome sugerido do APK:** \`${apkFilename}\`

> **Segurança:** este pacote **não** inclui chaves de licença, senhas, chaves de IA nem webhooks. Os colaboradores fazem login normalmente ao abrir o app.

---

## Opção 1 (Mais rápida): Instalar direto no Android pelo Chrome (Zero build)
1. Envie o link abaixo para os colaboradores no WhatsApp:
   \`${startUrl}\`
2. No Android (Chrome), abra o link e toque em **Instalar aplicativo** (ou menu **⋮ → Adicionar à tela inicial**).
3. O app abre em tela cheia com o ícone e nome de **${config.shortName}**.

---

## Opção 2 (Recomendada para gerar o arquivo \`.apk\` sem instalar Android Studio)
1. Crie um repositório privado no GitHub e envie os arquivos desta pasta.
2. Abra a aba **Actions → Compilar APK (${sanitizeApkSlug(tenant.slug)}) → Run workflow**.
3. Ao finalizar, baixe o arquivo \`.apk\` gerado em **Artifacts** e distribua para a equipe.

---

## Opção 3: Compilar localmente (Android Studio, Gradle ou Bubblewrap)
- **Windows:** execute \`GERAR_APK.bat\`
- **Linux / macOS:** execute \`chmod +x gerar-apk.sh && ./gerar-apk.sh\`
- **Android Studio:** abra a pasta \`android/\` e clique em **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
- **Publicação na Play Store (TWA):** use \`twa-manifest.json\` com \`@bubblewrap/cli\` e informe o SHA-256 da sua chave de assinatura na tela **App Android** do painel para ativar \`assetlinks.json\`.
`;
}

export interface BuiltTenantApkKit {
  zipBuffer: Buffer;
  filename: string;
  apkSuggestedFilename: string;
  config: TenantAndroidAppConfig;
  startUrl: string;
  fileCount: number;
}

export async function buildTenantApkKitZip(
  tenant: Pick<TenantRecord, 'id' | 'slug' | 'companyName' | 'androidAppConfig'>,
  baseUrl: string,
  buildOverride?: Pick<
    TenantApkBuildRecord,
    'versionName' | 'versionCode' | 'packageId' | 'defaultSection' | 'channel' | 'releaseNotes'
  >,
): Promise<BuiltTenantApkKit> {
  const baseConfig = resolveDefaultTenantApkConfig(tenant, baseUrl);
  const config: TenantAndroidAppConfig = buildOverride
    ? {
        ...baseConfig,
        versionName: buildOverride.versionName,
        versionCode: buildOverride.versionCode,
        packageId: buildOverride.packageId,
        defaultSection: buildOverride.defaultSection,
      }
    : baseConfig;
  const effectiveTenant = {
    ...tenant,
    androidAppConfig: config,
  };
  const safeSlug = sanitizeApkSlug(tenant.slug);
  const parsedServer = new URL(config.serverUrl);
  const startUrl = `${config.serverUrl}/app?tenant=${encodeURIComponent(safeSlug)}&section=${encodeURIComponent(config.defaultSection)}&source=apk`;
  const zipFilename = buildSafeApkDownloadFilename(safeSlug, `android-apk-kit-v${config.versionName}.zip`);
  const apkSuggestedFilename = buildSafeApkDownloadFilename(safeSlug, `equipe-v${config.versionName}.apk`);
  const packagePath = config.packageId.replace(/\./g, '/');

  // Render real crisp PNG launcher icons at every Android density
  const [icon48, icon72, icon96, icon144, icon180, icon192, icon512, iconMaskable512] =
    await Promise.all([
      renderTenantAppIconPng({ companyName: tenant.companyName, themeColor: config.themeColor, backgroundColor: config.backgroundColor, size: 48 }),
      renderTenantAppIconPng({ companyName: tenant.companyName, themeColor: config.themeColor, backgroundColor: config.backgroundColor, size: 72 }),
      renderTenantAppIconPng({ companyName: tenant.companyName, themeColor: config.themeColor, backgroundColor: config.backgroundColor, size: 96 }),
      renderTenantAppIconPng({ companyName: tenant.companyName, themeColor: config.themeColor, backgroundColor: config.backgroundColor, size: 144 }),
      renderTenantAppIconPng({ companyName: tenant.companyName, themeColor: config.themeColor, backgroundColor: config.backgroundColor, size: 180 }),
      renderTenantAppIconPng({ companyName: tenant.companyName, themeColor: config.themeColor, backgroundColor: config.backgroundColor, size: 192 }),
      renderTenantAppIconPng({ companyName: tenant.companyName, themeColor: config.themeColor, backgroundColor: config.backgroundColor, size: 512 }),
      renderTenantAppIconPng({ companyName: tenant.companyName, themeColor: config.themeColor, backgroundColor: config.backgroundColor, size: 512, maskable: true }),
    ]);

  const webManifest = buildTenantWebManifest(effectiveTenant, config.serverUrl);
  const twaManifest = buildTwaManifestJson(effectiveTenant, config.serverUrl);
  const assetLinks = buildAssetLinksEntries([effectiveTenant], config.serverUrl);
  const allowLocalCleartext =
    parsedServer.protocol === 'http:' &&
    (parsedServer.hostname === 'localhost' || parsedServer.hostname === '127.0.0.1');

  const safeConfigSnapshot = {
    tenantSlug: safeSlug,
    companyName: tenant.companyName,
    appName: config.appName,
    shortName: config.shortName,
    packageId: config.packageId,
    themeColor: config.themeColor,
    backgroundColor: config.backgroundColor,
    versionName: config.versionName,
    versionCode: config.versionCode,
    serverUrl: config.serverUrl,
    defaultSection: config.defaultSection,
    startUrl,
    sha256Fingerprints: config.sha256Fingerprints,
  };

  const prefix = `${safeSlug}-android-apk`;
  const entries: ZipEntryInput[] = [
    { name: `${prefix}/LEIA-ME-APK.md`, content: buildReadmeMd(tenant, config, startUrl, apkSuggestedFilename), compress: true },
    { name: `${prefix}/tenant-apk-config.json`, content: JSON.stringify(safeConfigSnapshot, null, 2), compress: true },
    { name: `${prefix}/twa-manifest.json`, content: JSON.stringify(twaManifest, null, 2), compress: true },
    { name: `${prefix}/assetlinks.json`, content: JSON.stringify(assetLinks, null, 2), compress: true },
    { name: `${prefix}/app/manifest.webmanifest`, content: JSON.stringify(webManifest, null, 2), compress: true },
    { name: `${prefix}/public/apple-touch-icon.png`, content: icon180 },
    { name: `${prefix}/public/icon-192.png`, content: icon192 },
    { name: `${prefix}/public/icon-512.png`, content: icon512 },
    { name: `${prefix}/public/icon-maskable-512.png`, content: iconMaskable512 },
    { name: `${prefix}/GERAR_APK.bat`, content: buildWindowsScript(safeSlug, config.packageId), compress: true },
    { name: `${prefix}/gerar-apk.sh`, content: buildUnixScript(safeSlug, config.packageId), compress: true },
    { name: `${prefix}/.github/workflows/build-apk.yml`, content: buildGitHubWorkflowYaml(safeSlug, config.versionName), compress: true },
    { name: `${prefix}/android/build.gradle`, content: buildRootGradle(), compress: true },
    { name: `${prefix}/android/settings.gradle`, content: buildSettingsGradle(config.shortName), compress: true },
    { name: `${prefix}/android/gradle.properties`, content: 'org.gradle.jvmargs=-Xmx1536m\nandroid.useAndroidX=true\n', compress: true },
    { name: `${prefix}/android/app/build.gradle`, content: buildAppGradle(config), compress: true },
    { name: `${prefix}/android/app/proguard-rules.pro`, content: '# Keep WebView JS bridges minimal\n', compress: true },
    { name: `${prefix}/android/app/src/main/AndroidManifest.xml`, content: buildAndroidManifestXml(config), compress: true },
    { name: `${prefix}/android/app/src/main/java/${packagePath}/MainActivity.java`, content: buildMainActivityJava(config, startUrl, parsedServer.hostname), compress: true },
    { name: `${prefix}/android/app/src/main/res/values/strings.xml`, content: `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="app_name">${escapeXml(config.appName)}</string>\n</resources>\n`, compress: true },
    { name: `${prefix}/android/app/src/main/res/values/colors.xml`, content: `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="colorPrimary">${escapeXml(config.themeColor)}</color>\n    <color name="colorBackground">${escapeXml(config.backgroundColor)}</color>\n</resources>\n`, compress: true },
    { name: `${prefix}/android/app/src/main/res/xml/network_security_config.xml`, content: buildNetworkSecurityConfigXml(parsedServer.hostname, allowLocalCleartext), compress: true },
    { name: `${prefix}/android/app/src/main/res/mipmap-mdpi/ic_launcher.png`, content: icon48 },
    { name: `${prefix}/android/app/src/main/res/mipmap-mdpi/ic_launcher_round.png`, content: icon48 },
    { name: `${prefix}/android/app/src/main/res/mipmap-hdpi/ic_launcher.png`, content: icon72 },
    { name: `${prefix}/android/app/src/main/res/mipmap-hdpi/ic_launcher_round.png`, content: icon72 },
    { name: `${prefix}/android/app/src/main/res/mipmap-xhdpi/ic_launcher.png`, content: icon96 },
    { name: `${prefix}/android/app/src/main/res/mipmap-xhdpi/ic_launcher_round.png`, content: icon96 },
    { name: `${prefix}/android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png`, content: icon144 },
    { name: `${prefix}/android/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.png`, content: icon144 },
    { name: `${prefix}/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png`, content: icon192 },
    { name: `${prefix}/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png`, content: icon192 },
  ];

  const zipBuffer = buildZipBuffer(entries);
  return {
    zipBuffer,
    filename: zipFilename,
    apkSuggestedFilename,
    config,
    startUrl,
    fileCount: entries.length,
  };
}
