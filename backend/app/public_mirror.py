"""
Public copy of the app's shared content, for guests.

Guests are never signed in to Firebase, so the database rules keep every
user-related node (profiles, chats, requests, emails…) closed to them.
To still let them read mantras, the calendar, Ekadashi pages and forum
questions, this job copies that content to `publicContent/*` with every
field that could identify a person removed. Only this server can write there.
"""
import hashlib
import json
import logging
from typing import Any

from app import firebase

log = logging.getLogger('sadhana.mirror')

# Field names that may identify a person — dropped at every depth
_DENY = {
  'comments', 'likedby', 'likes', 'upvotes', 'userid', 'username', 'userphoto', 'uid', 'photourl',
  'addedby', 'addedbyname', 'updatedby', 'createdby', 'requestedby', 'submittedby', 'approvedby',
  'reviewedby', 'by', 'author', 'authorid', 'authorname', 'reviewnote', 'replies', 'phone', 'name_of_user',
}


def _private(key: str) -> bool:
  k = str(key).lower()
  return k in _DENY or 'email' in k or k.endswith('by') or k.endswith('byname') or k.endswith('uid')


def _clean(v: Any) -> Any:
  if isinstance(v, dict):
    return {k: _clean(x) for k, x in v.items() if not _private(k)}
  if isinstance(v, list):
    return [_clean(x) for x in v]
  return v


def _questions(raw: dict) -> dict:
  out = {}
  for qid, q in (raw or {}).items():
    if not isinstance(q, dict) or q.get('hidden'):
      continue
    up = q.get('upvotes')
    out[qid] = {
      'id': qid,
      'title': q.get('title') or '',
      'content': q.get('content') or '',
      'category': q.get('category') or 'general',
      'tags': q.get('tags') or [],
      'timestamp': q.get('timestamp') or 0,
      'viewCount': q.get('viewCount') or 0,
      'answerCount': q.get('answerCount') or 0,
      'upvoteCount': len(up) if isinstance(up, (list, dict)) else 0,
    }
    if q.get('isGuest') and q.get('userName'):
      out[qid]['guestName'] = q['userName']  # a made-up "Guest-1234" name, not a real person
  return out


def _hidden_removed(raw: dict) -> dict:
  return {k: v for k, v in (raw or {}).items() if not (isinstance(v, dict) and v.get('hidden'))}


_last: dict = {}


def _publish(path: str, data: Any) -> bool:
  digest = hashlib.sha1(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()
  if _last.get(path) == digest:
    return False
  firebase.ref(f'publicContent/{path}').set(data or {})
  _last[path] = digest
  return True


def refresh_public_content() -> dict:
  changed = {}
  changed['slokas'] = _publish('slokas', _clean(_hidden_removed(firebase.val('slokas'))))
  changed['slokaLanguages'] = _publish('slokaLanguages', _clean(firebase.val('slokaLanguages')))
  changed['festivals'] = _publish('festivals', _clean(_hidden_removed(firebase.val('festivals'))))
  changed['ekadashi'] = _publish('ekadashi', _clean(firebase.val('ekadashi')))
  changed['questions'] = _publish('questions', _questions(firebase.val('questions')))
  if any(changed.values()):
    log.info('public content refreshed: %s', [k for k, v in changed.items() if v])
  return changed
