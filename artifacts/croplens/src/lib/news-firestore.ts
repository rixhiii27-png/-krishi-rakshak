import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { NewsArticle, NewsCategoryId, NewsPersonalizationPrefs } from './news-client';

export interface SavedArticleDoc {
  id: string;
  userId: string;
  articleId: string;
  title: string;
  summary: string;
  canonicalUrl: string;
  imageUrl?: string;
  category: string;
  sourceName: string;
  location: string;
  publishedAt: string;
  savedAt: string;
}

export interface NewsNotificationDoc {
  id: string;
  userId: string;
  articleId: string;
  title: string;
  category: string;
  sourceName: string;
  canonicalUrl: string;
  reason?: string;
  read: boolean;
  createdAt: string;
}

const LOCAL_PREFS_KEY = 'krishi_news_prefs_v2';
const DEFAULT_PREFS: NewsPersonalizationPrefs = {
  state: 'Karnataka',
  district: '',
  crops: [],
  interests: [],
  categories: [],
  notificationsEnabled: false,
  subscribedCategories: [],
};

function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export function loadLocalNewsPrefs(): NewsPersonalizationPrefs {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      state: typeof parsed.state === 'string' ? parsed.state : 'Karnataka',
      district: typeof parsed.district === 'string' ? parsed.district : '',
      crops: Array.isArray(parsed.crops) ? parsed.crops.slice(0, 15) : [],
      interests: Array.isArray(parsed.interests) ? parsed.interests.slice(0, 15) : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories.slice(0, 12) : [],
      notificationsEnabled: Boolean(parsed.notificationsEnabled),
      subscribedCategories: Array.isArray(parsed.subscribedCategories)
        ? parsed.subscribedCategories.slice(0, 12)
        : [],
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveLocalNewsPrefs(prefs: NewsPersonalizationPrefs): void {
  try {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota
  }
}

export const newsFirestore = {
  // 1. Saved Articles (Bookmarks)
  async getSavedArticles(userId: string): Promise<SavedArticleDoc[]> {
    if (!userId || !auth.currentUser) return [];
    const path = 'saved_articles';
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', userId),
        limit(50),
      );
      const snap = await getDocs(q);
      const docs = snap.docs.map((d) => d.data() as SavedArticleDoc);
      docs.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
      return docs;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveArticleBookmark(userId: string, article: NewsArticle): Promise<SavedArticleDoc> {
    const safeDocId = sanitizeFirestoreId(`${userId.slice(0, 28)}_${article.id}`);
    const path = `saved_articles/${safeDocId}`;
    const payload: SavedArticleDoc = {
      id: safeDocId,
      userId: sanitizeFirestoreId(userId),
      articleId: sanitizeFirestoreId(article.id),
      title: article.title.slice(0, 320),
      summary: (article.summary || '').slice(0, 1000),
      canonicalUrl: article.canonicalUrl.slice(0, 1000),
      ...(article.imageUrl ? { imageUrl: article.imageUrl.slice(0, 1000) } : {}),
      category: String(article.category).slice(0, 60),
      sourceName: article.sourceName.slice(0, 160),
      location: (article.location || 'India').slice(0, 120),
      publishedAt: article.publishedAt.slice(0, 40),
      savedAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'saved_articles', safeDocId), payload);
      return payload;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async removeArticleBookmark(userId: string, articleId: string): Promise<void> {
    const safeDocId = sanitizeFirestoreId(`${userId.slice(0, 28)}_${articleId}`);
    const path = `saved_articles/${safeDocId}`;
    try {
      await deleteDoc(doc(db, 'saved_articles', safeDocId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // 2. User News Preferences & Category Subscriptions
  async getUserNewsPreferences(userId: string): Promise<NewsPersonalizationPrefs | null> {
    if (!userId || !auth.currentUser) return null;
    const path = `user_news_preferences/${userId}`;
    try {
      const snap = await getDoc(doc(db, 'user_news_preferences', userId));
      if (!snap.exists()) return null;
      const data = snap.data();
      return {
        state: typeof data.state === 'string' ? data.state : 'Karnataka',
        district: typeof data.district === 'string' ? data.district : '',
        crops: Array.isArray(data.crops) ? data.crops.map(String) : [],
        interests: Array.isArray(data.interests) ? data.interests.map(String) : [],
        categories: Array.isArray(data.categories) ? (data.categories as NewsCategoryId[]) : [],
        notificationsEnabled: Boolean(data.notificationsEnabled),
        subscribedCategories: Array.isArray(data.subscribedCategories)
          ? (data.subscribedCategories as NewsCategoryId[])
          : [],
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async saveUserNewsPreferences(userId: string, prefs: NewsPersonalizationPrefs): Promise<void> {
    saveLocalNewsPrefs(prefs);
    if (!userId || !auth.currentUser) return;
    const path = `user_news_preferences/${userId}`;
    const payload = {
      userId: sanitizeFirestoreId(userId),
      state: (prefs.state || 'Karnataka').slice(0, 80),
      district: (prefs.district || '').slice(0, 80),
      crops: prefs.crops.slice(0, 15).map((s) => String(s).slice(0, 60)),
      interests: prefs.interests.slice(0, 15).map((s) => String(s).slice(0, 60)),
      categories: prefs.categories.slice(0, 12).map((s) => String(s).slice(0, 60)),
      notificationsEnabled: Boolean(prefs.notificationsEnabled),
      subscribedCategories: prefs.subscribedCategories.slice(0, 12).map((s) => String(s).slice(0, 60)),
      updatedAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'user_news_preferences', userId), payload, { merge: false });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  // 3. Opt-in Deduplicated News Notifications
  async getNewsNotifications(userId: string): Promise<NewsNotificationDoc[]> {
    if (!userId || !auth.currentUser) return [];
    const path = 'news_notifications';
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', userId),
        limit(30),
      );
      const snap = await getDocs(q);
      const docs = snap.docs.map((d) => d.data() as NewsNotificationDoc);
      docs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return docs;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  /**
   * Generates opt-in alerts strictly for breaking or subscribed-category news
   * using deterministic doc ID (`${uid}_${articleId}`) so duplicate alerts
   * for the exact same article can NEVER be created.
   */
  async syncOptInNewsNotifications(
    userId: string,
    prefs: NewsPersonalizationPrefs,
    articles: NewsArticle[],
    existingNotifs: NewsNotificationDoc[],
  ): Promise<NewsNotificationDoc[]> {
    if (!userId || !auth.currentUser || !prefs.notificationsEnabled) return existingNotifs;

    const existingArticleIds = new Set(existingNotifs.map((n) => n.articleId));
    const subscribedSet = new Set(prefs.subscribedCategories);

    // Only alert on truly relevant recent news (last 48h): breaking OR matching subscribed category/district
    const candidates = articles
      .filter((a) => {
        if (existingArticleIds.has(a.id)) return false;
        const ageHours = (Date.now() - Date.parse(a.publishedAt)) / 3_600_000;
        if (ageHours > 48) return false;
        if (a.isBreaking) return true;
        if (subscribedSet.size > 0 && (subscribedSet.has(a.category) || a.secondaryCategories.some((c) => subscribedSet.has(c)))) {
          return true;
        }
        return false;
      })
      .slice(0, 3); // Avoid notification fatigue: max 3 new alerts per session

    const created: NewsNotificationDoc[] = [];
    for (const article of candidates) {
      const notifId = sanitizeFirestoreId(`ntf_${userId.slice(0, 20)}_${article.id}`);
      const path = `news_notifications/${notifId}`;
      const docPayload: NewsNotificationDoc = {
        id: notifId,
        userId: sanitizeFirestoreId(userId),
        articleId: sanitizeFirestoreId(article.id),
        title: article.title.slice(0, 320),
        category: String(article.category).slice(0, 60),
        sourceName: article.sourceName.slice(0, 160),
        canonicalUrl: article.canonicalUrl.slice(0, 1000),
        reason: article.isBreaking
          ? (article.breakingReason || 'Breaking Agriculture Update').slice(0, 160)
          : `Subscribed category: ${article.category}`.slice(0, 160),
        read: false,
        createdAt: new Date().toISOString(),
      };
      try {
        // Deterministic ID check prevents recreating an already-dismissed or existing alert
        const ref = doc(db, 'news_notifications', notifId);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, docPayload);
          created.push(docPayload);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }

    return [...created, ...existingNotifs];
  },

  async markNotificationRead(notifId: string): Promise<void> {
    const path = `news_notifications/${notifId}`;
    try {
      await updateDoc(doc(db, 'news_notifications', notifId), { read: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteNotification(notifId: string): Promise<void> {
    const path = `news_notifications/${notifId}`;
    try {
      await deleteDoc(doc(db, 'news_notifications', notifId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};
