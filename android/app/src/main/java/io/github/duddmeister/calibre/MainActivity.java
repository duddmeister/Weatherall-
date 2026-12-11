package io.github.duddmeister.calibre;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrivacyPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Private from the first frame: no screenshots, and a blank card in the list of recent apps.
        // The page turns this off again once it has loaded, if the person has chosen to.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
}
