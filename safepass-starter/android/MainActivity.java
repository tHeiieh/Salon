package app.safepass.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final Map<String, String> ASSETS = Map.of(
        "/index.html", "text/html",
        "/styles.css", "text/css",
        "/app.js", "text/javascript"
    );
    private FrameLayout content;
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        if (night) setTheme(android.R.style.Theme_Material_NoActionBar);
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setDecorFitsSystemWindows(false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);

        int background = Color.rgb(night ? 21 : 245, night ? 28 : 245, night ? 25 : 237);
        content = new FrameLayout(this);
        content.setBackgroundColor(background);
        content.setOnApplyWindowInsetsListener((view, windowInsets) -> {
            Insets insets = windowInsets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return WindowInsets.CONSUMED;
        });

        webView = new WebView(this);
        webView.setBackgroundColor(background);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        webView.setWebViewClient(new LocalClient());
        content.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(content);

        // Installing the content view creates the decor view that owns the controller.
        int lightBars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        WindowInsetsController controller = window.getInsetsController();
        if (controller != null) controller.setSystemBarsAppearance(night ? 0 : lightBars, lightBars);

        webView.loadUrl("https://" + ASSET_HOST + "/index.html");
    }

    @Override
    protected void onPause() {
        webView.evaluateJavascript("window.dispatchEvent(new Event('pagehide'));", null);
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onDestroy() {
        content.removeView(webView);
        webView.destroy();
        super.onDestroy();
    }

    private static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && ASSET_HOST.equals(uri.getHost());
    }

    private final class LocalClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if (isLocal(uri) && path != null && ASSETS.containsKey(path)) {
                try {
                    return new WebResourceResponse(ASSETS.get(path), "UTF-8", getAssets().open(path.substring(1)));
                } catch (IOException ignored) {
                    // Return a local 404 when the APK asset is missing.
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Map.of(),
                new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isLocal(uri)) return false;
            if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    Toast.makeText(MainActivity.this, "No browser is available to open this source.", Toast.LENGTH_SHORT).show();
                }
            }
            return true;
        }
    }
}

