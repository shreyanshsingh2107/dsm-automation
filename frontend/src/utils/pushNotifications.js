let registration = null;
let subscription = null;

export async function getServiceWorkerRegistration() {
  if (!registration) {
    registration = await navigator.serviceWorker.ready;
  }
  return registration;
}

export async function initializePushNotifications() {
  if (!('Notification' in window)) {
    console.warn('This browser does not support notifications');
    return false;
  }

  if (!('serviceWorker' in navigator)) {
    console.warn('This browser does not support service workers');
    return false;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      console.warn('Notification permission denied');
      return false;
    }

    registration = await navigator.serviceWorker.register('/sw.js');
    console.log('Service Worker registered');

    return true;
  } catch (error) {
    console.error('Error initializing push notifications:', error);
    return false;
  }
}

export async function subscribeToPushNotifications(api) {
  try {
    if (!registration) {
      const initialized = await initializePushNotifications();
      if (!initialized) {
        throw new Error('Failed to initialize push notifications');
      }
    }

    const response = await api.get('/notifications/vapid-key');
    const vapidPublicKey = response.data.publicKey;

    if (!vapidPublicKey) {
      throw new Error('VAPID public key not available');
    }

    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });

    const subscribeResponse = await api.post('/notifications/subscribe', {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: arrayBufferToBase64(subscription.getKey('p256dh')),
        auth: arrayBufferToBase64(subscription.getKey('auth')),
      },
    });

    console.log('Subscribed to push notifications:', subscribeResponse.data);
    return true;
  } catch (error) {
    console.error('Error subscribing to push notifications:', error);
    return false;
  }
}

export async function unsubscribeFromPushNotifications(api) {
  try {
    if (subscription) {
      await subscription.unsubscribe();
      await api.delete('/notifications/unsubscribe');
      subscription = null;
      console.log('Unsubscribed from push notifications');
    }
    return true;
  } catch (error) {
    console.error('Error unsubscribing from push notifications:', error);
    return false;
  }
}

export async function isSubscribed() {
  if (!registration) {
    return false;
  }
  const sub = await registration.pushManager.getSubscription();
  return sub !== null;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/\-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

