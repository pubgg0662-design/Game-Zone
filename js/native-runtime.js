var capacitor = window.Capacitor;
if (
  capacitor &&
  typeof capacitor.getPlatform === 'function' &&
  typeof capacitor.isNativePlatform === 'function' &&
  capacitor.getPlatform() === 'android' &&
  capacitor.isNativePlatform()
) {
  document.body.classList.add('platform-android');

  document.querySelectorAll('[data-android-copy]').forEach(function (element) {
    element.textContent = element.getAttribute('data-android-copy');
  });

  var androidStyles = document.createElement('link');
  androidStyles.rel = 'stylesheet';
  androidStyles.href = 'css/android.css';
  document.head.appendChild(androidStyles);

  var viewport = document.querySelector('meta[name="viewport"]');
  if (viewport) viewport.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');

  if (window.GZ && window.GZ.app && typeof window.GZ.app.render === 'function') {
    window.GZ.app.render();
  }

  Promise.all([
    import('@capacitor/app'),
    import('@capacitor/filesystem'),
    import('@capacitor/share')
  ]).then(function (modules) {
    var App = modules[0].App;
    var filesystem = modules[1];
    var Share = modules[2].Share;
    var GZ = window.GZ;

    GZ.native = {
      exportBackup: async function (contents, filename) {
        var saved = await filesystem.Filesystem.writeFile({
          path: filename,
          data: contents,
          directory: filesystem.Directory.Cache,
          encoding: filesystem.Encoding.UTF8
        });
        await Share.share({
          title: 'GAMEZONE backup',
          text: 'GAMEZONE local player and score backup',
          url: saved.uri,
          dialogTitle: 'Save or share backup'
        });
      }
    };

    App.addListener('backButton', function () {
      if (GZ.app.handleAndroidBack() === 'exit') {
        App.exitApp().catch(function (error) {
          console.error('GAMEZONE: Android app could not exit.', error);
        });
      }
    }).catch(function (error) {
      console.error('GAMEZONE: Android Back listener could not be registered.', error);
    });
  }).catch(function (error) {
    console.error('GAMEZONE: Android native features could not be loaded.', error);
  });
}
