// Run on a computer with Java:  npm run test:rules
// (starts the Firestore emulator, loads firestore.rules and runs these checks)
import test, { after, before } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, getDocs, collection, query, where, addDoc } from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'bethel-rules-test', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'students/s1'), { studentId: 'B101', name: 'Gopi', phone: '999' });
    await setDoc(doc(db, 'students/s2'), { studentId: 'B102', name: 'Ruth', phone: '888' });
    await setDoc(doc(db, 'parents/p1'), { uid: 'p1', role: 'PARENT', studentId: 'B101' });
    await setDoc(doc(db, 'teachers/t1'), { uid: 't1', role: 'TEACHER', approvalState: 'approved' });
    await setDoc(doc(db, 'teachers/t2'), { uid: 't2', role: 'TEACHER', approvalState: 'pending' });
    await setDoc(doc(db, 'admins/a1'), { uid: 'a1', name: 'New admin' });
    await setDoc(doc(db, 'chats/chat_global_room/messages/m1'), { senderId: 't1', content: 'hi' });
  });
});
after(() => env?.cleanup());

const as = uid => env.authenticatedContext(uid).firestore();

test('a parent reads only their own child', async () => {
  const db = as('p1');
  await assertSucceeds(getDoc(doc(db, 'students/s1')));
  await assertFails(getDoc(doc(db, 'students/s2')));
  await assertSucceeds(getDocs(query(collection(db, 'students'), where('studentId', '==', 'B101'))));
  await assertFails(getDocs(collection(db, 'students')));
  await assertFails(getDocs(query(collection(db, 'students'), where('studentId', '==', 'B102'))));
});

test('a parent cannot relink to another child', async () => {
  await assertFails(updateDoc(doc(as('p1'), 'parents/p1'), { studentId: 'B102' }));
  await assertSucceeds(updateDoc(doc(as('p1'), 'parents/p1'), { phone: '123' }));
});

test('teachers and admins (built-in or listed) see all students', async () => {
  await assertSucceeds(getDocs(collection(as('t1'), 'students')));
  await assertSucceeds(getDocs(collection(as('a1'), 'students')));
  await assertFails(getDocs(collection(as('t2'), 'students')));
});

test('live chat is staff-only and edits are sender or admin', async () => {
  await assertFails(getDocs(collection(as('p1'), 'chats/chat_global_room/messages')));
  await assertFails(addDoc(collection(as('p1'), 'chats/chat_global_room/messages'), { senderId: 'p1', content: 'x' }));
  await assertSucceeds(getDocs(collection(as('t1'), 'chats/chat_global_room/messages')));
  await assertFails(addDoc(collection(as('t1'), 'chats/chat_global_room/messages'), { senderId: 'someone-else' }));
  await assertSucceeds(updateDoc(doc(as('t1'), 'chats/chat_global_room/messages/m1'), { content: 'edited' }));
  await assertSucceeds(updateDoc(doc(as('a1'), 'chats/chat_global_room/messages/m1'), { deleted: true }));
});

test('teacher profiles are private to staff and the teacher', async () => {
  await assertFails(getDoc(doc(as('p1'), 'teachers/t1')));
  await assertSucceeds(getDoc(doc(as('t2'), 'teachers/t2')));
  await assertSucceeds(getDoc(doc(as('t1'), 'teachers/t2')));
});

test('only admins manage the admin list', async () => {
  await assertFails(setDoc(doc(as('t1'), 'admins/t1'), { uid: 't1' }));
  await assertSucceeds(setDoc(doc(as('a1'), 'admins/t1'), { uid: 't1' }));
  await assertSucceeds(getDoc(doc(as('a1'), 'admins/a1')));
});
