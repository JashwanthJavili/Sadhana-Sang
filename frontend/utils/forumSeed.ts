/**
 * Starter forum questions and answers (paraphrased from Srila Prabhupada's books, with the exact
 * Vedabase reference). Asked and answered by different devotees. Imported by an admin from the Forum page.
 */
export interface ForumSeedItem {
  slug: string;
  category: 'spiritual' | 'sadhana' | 'scripture' | 'lifestyle' | 'general';
  tags: string[];
  title: string;
  askedBy: string;
  answeredBy: string;
  answer: string;
  reference: { label: string; url: string };
}

export const FORUM_SEED: ForumSeedItem[] = [
  {
    slug: 'chanting-kali-yuga',
    category: 'sadhana',
    tags: ['chanting', 'maha-mantra', 'kali-yuga'],
    title: 'Why is chanting the Hare Krishna Maha-mantra so important in Kali-yuga?',
    askedBy: 'Sraddha Devi Dasi',
    answeredBy: 'Hari-nama Das',
    answer:
      'In Kali-yuga, chanting the holy names of the Lord is the recommended process for spiritual realization. Through sincere chanting, our hearts gradually become purified, our attachment to material things decreases, and our love for Krishna develops. Even amidst our daily responsibilities, chanting helps us remember Krishna and remain spiritually connected to Him.',
    reference: { label: 'Sri Caitanya-caritamrta, Adi-lila 17.21', url: 'https://vedabase.io/en/library/cc/adi/17/21/' },
  },
  {
    slug: 'distracted-mind',
    category: 'sadhana',
    tags: ['chanting', 'mind', 'concentration'],
    title: 'What should we do when our mind becomes distracted during chanting?',
    askedBy: 'Manohar Das',
    answeredBy: 'Dhairya Krishna Das',
    answer:
      'Krishna explains that the mind can become either our friend or our enemy. Rather than becoming discouraged by distractions, we should patiently bring our attention back to the holy names. By practising regularly, avoiding unnecessary distractions, and engaging the mind in Krishna’s service, we can gradually develop steadiness and concentration.',
    reference: { label: 'Bhagavad-gita As It Is 6.5', url: 'https://vedabase.io/en/library/bg/6/5/' },
  },
  {
    slug: 'small-offering',
    category: 'spiritual',
    tags: ['offering', 'devotion', 'bhakti'],
    title: 'Does Krishna accept even a small offering made by an ordinary devotee?',
    askedBy: 'Bhakti-lata Devi Dasi',
    answeredBy: 'Premananda Das',
    answer:
      'Yes. Krishna explains that He accepts even a leaf, flower, fruit, or water when offered with love and devotion. The value of an offering is not determined by its cost or grandeur but by the sincerity and devotion with which it is offered. Even a simple offering becomes spiritually meaningful when made with genuine love for Krishna.',
    reference: { label: 'Bhagavad-gita As It Is 9.26', url: 'https://vedabase.io/en/library/bg/9/26/' },
  },
  {
    slug: 'need-of-guru',
    category: 'scripture',
    tags: ['guru', 'scripture', 'guidance'],
    title: 'Why do we need a spiritual master when we can read scriptures ourselves?',
    askedBy: 'Jijnasu Gaura Das',
    answeredBy: 'Gurupriya Devi Dasi',
    answer:
      'Scriptures provide spiritual knowledge, while a genuine spiritual master helps us understand and apply that knowledge correctly. Krishna advises approaching a realized spiritual teacher with humility, sincere questions, and a service attitude. Under proper guidance, spiritual knowledge becomes practical and helps us progress steadily in devotional life.',
    reference: { label: 'Bhagavad-gita As It Is 4.34', url: 'https://vedabase.io/en/library/bg/4/34/' },
  },
  {
    slug: 'eternal-soul',
    category: 'spiritual',
    tags: ['soul', 'reincarnation', 'bhagavad-gita'],
    title: 'If the soul is eternal, why do we experience birth, old age, and death?',
    askedBy: 'Nitya-priya Devi Dasi',
    answeredBy: 'Tattva-darshana Das',
    answer:
      'Krishna explains that the soul is different from the temporary material body. Just as the body changes from childhood to youth and old age, the eternal soul continues to exist even after the body dies. Understanding this helps us recognize that our true identity is spiritual, encouraging us to use human life for self-realization and developing our relationship with Krishna.',
    reference: { label: 'Bhagavad-gita As It Is 2.13', url: 'https://vedabase.io/en/library/bg/2/13/' },
  },
];
