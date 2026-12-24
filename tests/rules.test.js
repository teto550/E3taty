// اختبار قواعد Firestore (firestore.rules) على الـ emulator. محتاج Java و Node.
// التشغيل:  cd tests && npm install && npm test
// كل سطر PASS/FAIL بيشرح سيناريو. لو غيّرت القواعد وفيه سطر FAIL، يا إما القاعدة غلط يا إما الاختبار محتاج يتحدّث.
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = async (name, p) => { try { await assertSucceeds(p); pass++; console.log('  PASS ', name); } catch (e) { fail++; console.log('  FAIL ', name, '(expected allow):', String(e.message).slice(0, 110)); } };
const no = async (name, p) => { try { await assertFails(p); pass++; console.log('  PASS ', name); } catch (e) { fail++; console.log('  FAIL ', name, '(expected deny)'); } };
const ADMIN_EMAIL = 'devidemele@gmail.com';

(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-e3taty', firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8089 } });
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await db.doc('servants/ADM').set({ name: 'أدمن', email: ADMIN_EMAIL, role: 'admin', status: 'approved' });
    await db.doc('servants/S1').set({ name: 'خادمة 1', email: 's1@x.com', role: 'servant', status: 'approved', assignedClass: 'c1' });
    await db.doc('servants/S2').set({ name: 'خادمة 2', email: 's2@x.com', role: 'servant', status: 'approved', assignedClass: 'c2' });
    await db.doc('servants/NOCLS').set({ name: 'من غير فصل', email: 'n@x.com', role: 'servant', status: 'approved', assignedClass: '' });
    await db.doc('servants/PEND').set({ name: 'لسه', email: 'p@x.com', role: 'servant', status: 'pending', assignedClass: 'c1' });
    await db.doc('servants/PEND2').set({ name: 'لسه 2', email: 'p2@x.com', role: 'servant', status: 'pending', assignedClass: 'c1' });
    await db.doc('classes/c1').set({ name: 'أولى' });
    await db.doc('roles/r1').set({ name: 'دور', pendingNames: ['أ', 'ب', 'ج', 'د', 'ه', 'و', 'ز'] });
    await db.doc('students/k1').set({ name: 'مخدومة 1', classSection: 'c1' });
    await db.doc('students/k2').set({ name: 'مخدومة 2', classSection: 'c2' });
    await db.doc('attendance/a1').set({ studentId: 'k1', classSection: 'c1', byUid: 'S1' });
    await db.doc('messageTemplates/m1').set({ text: 'x', classSection: 'c1', byUid: 'S1' });
    await db.doc('messageTemplates/m2').set({ text: 'y', classSection: 'c1', byUid: 'OTHER' });
    await db.doc('config/meta').set({ studentsRev: 1 });
    await db.doc('activityLog/l1').set({ uid: 'S1', action: 'x' });
  });
  const as = (uid, email) => env.authenticatedContext(uid, { email: email || uid.toLowerCase() + '@x.com', email_verified: true }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const ADM = as('ADM', ADMIN_EMAIL), S1 = as('S1', 's1@x.com'), S2 = as('S2', 's2@x.com'), NOCLS = as('NOCLS', 'n@x.com'), PEND = as('PEND', 'p@x.com');

  console.log('== فورم التسجيل (من غير تسجيل دخول)');
  await no('أي حد من غير حساب يقرا الفصول', anon.doc('classes/c1').get());
  await no('أي حد من غير حساب يقرا الأدوار', anon.doc('roles/r1').get());
  await ok('حساب لسه معمول (خطوة 2 من التسجيل) يقرا الفصول', as('NEWBIE').doc('classes/c1').get());
  await ok('حساب لسه معمول (خطوة 2 من التسجيل) يقرا الأدوار', as('NEWBIE').doc('roles/r1').get());
  await no('أي حد يقرا المخدومين', anon.doc('students/k1').get());
  await no('أي حد يقرا الخادمات', anon.collection('servants').get());
  await no('أي حد يكتب فصل', anon.doc('classes/cX').set({ name: 'x' }));

  console.log('== التسجيل');
  const NEW = as('NEW', 'new@x.com');
  await no('حساب جديد يسجّل نفسه أدمن', NEW.doc('servants/NEW').set({ name: 'n', email: 'new@x.com', role: 'admin', status: 'pending' }));
  await no('حساب جديد يسجّل نفسه معتمد', NEW.doc('servants/NEW').set({ name: 'n', email: 'new@x.com', role: 'servant', status: 'approved' }));
  await no('حساب جديد بإيميل مش بتاعه', NEW.doc('servants/NEW').set({ name: 'n', email: 'other@x.com', role: 'servant', status: 'pending' }));
  await no('حساب جديد يسجّل مكان حد تاني', NEW.doc('servants/OTHER').set({ name: 'n', email: 'new@x.com', role: 'servant', status: 'pending' }));
  await no('حساب جديد يحط عدّادات حضور لنفسه', NEW.doc('servants/NEW').set({ name: 'n', email: 'new@x.com', role: 'servant', status: 'pending', meetingCount: 50 }));
  await ok('حساب جديد pending عادي', NEW.doc('servants/NEW').set({ name: 'n', email: 'new@x.com', role: 'servant', status: 'pending' }));
  const FAKE = env.authenticatedContext('FAKE', { email: ADMIN_EMAIL, email_verified: false }).firestore();
  await no('إيميل الأدمن من غير تأكيد ميبقاش أدمن', FAKE.doc('servants/FAKE').set({ name: 'x', email: ADMIN_EMAIL, role: 'admin', status: 'approved' }));
  const REAL = env.authenticatedContext('REAL', { email: ADMIN_EMAIL, email_verified: true }).firestore();
  await ok('الأدمن الأساسي بإيميل متأكد يعمل حسابه أدمن', REAL.doc('servants/REAL').set({ name: 'x', email: ADMIN_EMAIL, role: 'admin', status: 'approved' }));

  console.log('== حساب الخادمة');
  await ok('الخادمة تقرا حسابها', S1.doc('servants/S1').get());
  await no('الخادمة تقرا حساب خادمة تانية', S1.doc('servants/S2').get());
  await no('الخادمة تعرض كل الخادمات', S1.collection('servants').get());
  await ok('الأدمن يعرض كل الخادمات', ADM.collection('servants').get());
  await ok('الخادمة تعدّل اسمها وتليفونها', S1.doc('servants/S1').update({ name: 'جديد', phone: '011' }));
  await no('الخادمة تغيّر دورها لأدمن', S1.doc('servants/S1').update({ role: 'admin' }));
  await no('الخادمة تغيّر فصلها بنفسها', S1.doc('servants/S1').update({ assignedClass: 'c1,c2' }));
  await no('حساب pending يعتمد نفسه', PEND.doc('servants/PEND').update({ status: 'approved' }));
  await ok('الأدمن يعتمد حساب', ADM.doc('servants/PEND2').update({ status: 'approved' }));
  await no('الخادمة تمسح حساب', S1.doc('servants/S2').delete());

  const reg = (id, d) => as(id).doc('servants/' + id).set({ name: 'n', email: id.toLowerCase() + '@x.com', phone: '010', address: 'x', assignedClass: 'c1', status: 'pending', role: 'servant', createdAt: new Date(), lastActive: new Date(), ...d });
  await ok('الفورم كامل زي ما البرنامج بيكتبه', reg('R1', {}));
  await no('حساب جديد يحط supervisorClass', reg('R3', { supervisorClass: 'c1,c2' }));
  await no('حساب جديد يربط نفسه بأدوار', reg('R4', { roleIds: ['r1'], roleId: 'r1' }));
  await no('حساب جديد يطلب كذا فصل مرة واحدة', reg('R5', { assignedClass: 'c1,c2' }));

  console.log('== المخدومين: كل خادمة فصولها بس');
  await ok('S1 تقرا مخدومة فصلها', S1.doc('students/k1').get());
  await no('S1 تقرا مخدومة فصل تاني', S1.doc('students/k2').get());
  await ok('S1 تعمل query على فصلها', S1.collection('students').where('classSection', 'in', ['c1']).get());
  await no('S1 تعمل query على كل المخدومين', S1.collection('students').get());
  await no('خادمة من غير فصل تقرا مخدومين', NOCLS.doc('students/k1').get());
  await no('حساب pending يقرا مخدومين فصله', PEND.doc('students/k1').get());
  await ok('S1 تضيف مخدومة في فصلها', S1.doc('students/k3').set({ name: 'ج', classSection: 'c1' }));
  await no('S1 تضيف مخدومة في فصل تاني', S1.doc('students/k4').set({ name: 'د', classSection: 'c2' }));
  await no('S1 تنقل مخدومة لفصل مش بتاعها', S1.doc('students/k1').update({ classSection: 'c2' }));
  await no('S1 تمسح مخدومة', S1.doc('students/k1').delete());
  await ok('الأدمن يقرا أي مخدومة', ADM.doc('students/k2').get());

  await ok('S1 تحط صورة', S1.doc('students/k1').update({ photo: 'data:image/jpeg;base64,AAAA' }));
  await no('S1 تحط كلام مكان الصورة', S1.doc('students/k1').update({ photo: "x');background:url('//evil" }));
  await ok('S1 تمسح الصورة', S1.doc('students/k1').update({ photo: '' }));
  await no('S1: الاسم مش نص', S1.doc('students/k1').update({ name: { a: 1 } }));
  await no('S1: اسم طويل جدًا', S1.doc('students/k1').update({ name: 'x'.repeat(5000) }));
  await ok('S1: تعديل الاسم عادي', S1.doc('students/k1').update({ name: 'مخدوم 1' }));
  await no('S1 تضيف مخدوم بـ id فيه كود', S1.doc("students/a');alert(1)").set({ name: 'x', classSection: 'c1' }));

  console.log('== الحضور');
  await ok('S1 تسجّل حضور في فصلها باسمها', S1.doc('attendance/a2').set({ studentId: 'k1', classSection: 'c1', byUid: 'S1' }));
  await no('S1 تسجّل حضور باسم خادمة تانية', S1.doc('attendance/a3').set({ studentId: 'k1', classSection: 'c1', byUid: 'S2' }));
  await no('S1 تسجّل حضور في فصل تاني', S1.doc('attendance/a4').set({ studentId: 'k2', classSection: 'c2', byUid: 'S1' }));
  await no('S2 تقرا حضور فصل S1', S2.doc('attendance/a1').get());
  await no('الخادمة تسجّل حضور الخادمات', S1.doc('servantAttendance/x').set({ uid: 'S2' }));
  await ok('الأدمن يسجّل حضور الخادمات', ADM.doc('servantAttendance/x').set({ uid: 'S2' }));

  console.log('== قايمة الأسماء الجاهزة (roles.pendingNames)');
  await no('حساب pending يشيل اسم من القايمة', PEND.doc('roles/r1').update({ pendingNames: ['ب', 'ج', 'د', 'ه', 'و', 'ز'] }));
  await ok('الأدمن يشيل اسم من القايمة', ADM.doc('roles/r1').update({ pendingNames: ['ب', 'ج', 'د', 'ه', 'و', 'ز'] }));
  await no('حساب يضيف اسم للقايمة', S1.doc('roles/r1').update({ pendingNames: ['ب', 'ج', 'د', 'ه', 'و', 'ز', 'جديد'] }));
  await no('حساب يمسح القايمة كلها', S1.doc('roles/r1').update({ pendingNames: [] }));
  await no('حساب من غير مستند خادمة يعدّل القايمة', as('GHOST').doc('roles/r1').update({ pendingNames: ['ج'] }));

  console.log('== الرسائل والسجل والإعدادات');
  await ok('S1 تقرا رسايل فصلها', S1.doc('messageTemplates/m1').get());
  await no('S2 تقرا رسايل فصل S1', S2.doc('messageTemplates/m1').get());
  await ok('S1 تكتب رسالة باسمها', S1.collection('messageTemplates').add({ name: 'ن', text: 't', classSection: 'c1', byUid: 'S1' }));
  await no('S1 تكتب رسالة باسم حد تاني', S1.collection('messageTemplates').add({ name: 'ن', text: 't', classSection: 'c1', byUid: 'S2' }));
  await ok('S1 تمسح رسالة خادمة تانية في فصلها (زي الأول)', S1.doc('messageTemplates/m2').delete());
  await ok('S1 تمسح رسالتها', S1.doc('messageTemplates/m1').delete());
  await no('S2 تمسح رسالة فصل S1', S2.doc('messageTemplates/m1').delete());
  await ok('S1 تكتب في السجل باسمها', S1.doc('activityLog/l2').set({ uid: 'S1', action: 'x' }));
  await no('S1 تكتب في السجل باسم حد تاني', S1.doc('activityLog/l3').set({ uid: 'S2', action: 'x' }));
  await no('S1 تقرا السجل', S1.doc('activityLog/l1').get());
  await ok('الأدمن يقرا السجل', ADM.doc('activityLog/l1').get());
  await ok('S1 تزوّد عدّاد المخدومين', S1.doc('config/meta').update({ studentsRev: 2 }));
  await no('S1 ترجّع عدّاد المخدومين لورا', S1.doc('config/meta').update({ studentsRev: 1 }));
  await no('S1 تنطّ بعدّاد المخدومين', S1.doc('config/meta').update({ studentsRev: 50 }));
  await no('S1 تحط classFieldMig = false', S1.doc('config/meta').update({ classFieldMig: false }));
  await no('S1 تكتب حاجة تانية في الإعدادات', S1.doc('config/meta').update({ other: 1 }));
  await ok('S1 تسجّل وقت استخدامها', S1.doc('usage/S1_2026-12-12').set({ uid: 'S1', day: '2026-12-12', ms: 1 }));
  await no('S1 تسجّل وقت استخدام حد تاني', S1.doc('usage/S2_2026-12-12').set({ uid: 'S2', day: '2026-12-12', ms: 1 }));
  await no('أي collection مش معروفة ممنوعة', ADM.doc('random/x').set({ a: 1 }));

  await env.cleanup();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
