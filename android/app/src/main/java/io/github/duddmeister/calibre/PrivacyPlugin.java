package io.github.duddmeister.calibre;

import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The two things about privacy that only the phone itself can do.
 *
 * "Secure" keeps the app out of screenshots and blanks it in the list of recent apps.
 *
 * "Plain" swaps the name and icon on the home screen for a neutral one. The app has two ways
 * in, declared in the manifest as aliases of the one activity: its own, and a plain one. Only
 * one is switched on at a time.
 */
@CapacitorPlugin(name = "Privacy")
public class PrivacyPlugin extends Plugin {

    private static final String OWN = ".LauncherOwn";
    private static final String PLAIN = ".LauncherPlain";

    private ComponentName way(String alias) {
        // Aliases are named in the manifest's own namespace, which is this class's package.
        return new ComponentName(getContext().getPackageName(), PrivacyPlugin.class.getPackage().getName() + alias);
    }

    private boolean plain() {
        int state = getContext().getPackageManager().getComponentEnabledSetting(way(PLAIN));
        return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    /** The name shown over the app's card in the list of recent apps. */
    @SuppressWarnings("deprecation")
    private void nameTask(boolean plain) {
        String label = getContext().getString(plain ? R.string.plain_name : R.string.app_name);
        getActivity().setTaskDescription(new ActivityManager.TaskDescription(label));
    }

    @Override
    public void load() {
        // A fresh start has the activity's own name on its card: put the plain one back if that is in use.
        if (plain()) getActivity().runOnUiThread(() -> nameTask(true));
    }

    @PluginMethod
    public void setSecure(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        getActivity()
            .runOnUiThread(() -> {
                if (on) {
                    getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                } else {
                    getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
                call.resolve();
            });
    }

    @PluginMethod
    public void setPlain(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        PackageManager pm = getContext().getPackageManager();
        // Switch the wanted one on before the other goes off, so there is never a moment with no way in.
        pm.setComponentEnabledSetting(way(on ? PLAIN : OWN), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        pm.setComponentEnabledSetting(way(on ? OWN : PLAIN), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        getActivity()
            .runOnUiThread(() -> {
                nameTask(on);
                call.resolve();
            });
    }

    @PluginMethod
    public void getPlain(PluginCall call) {
        JSObject out = new JSObject();
        out.put("on", plain());
        call.resolve(out);
    }
}
