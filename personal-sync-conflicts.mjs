// Text-only DOM rendering prevents record content from becoming executable markup.
export const conflictLabels={
 he:['גרסאות מתנגשות','במכשיר שלי','בשרת','שמירת הגרסה שלי','שמירת גרסת השרת','הרשומה נמחקה','הגרסאות יישארו שמורות עד לבחירה','לא ניתן לשחזר רשומה שנמחקה באותו מזהה','הבחירה לא נשמרה. יש לנסות שוב.'],
 en:['Conflicting versions','On my device','On the server','Keep my version','Keep server version','Record deleted','Both versions are kept until you choose','A deleted record cannot be restored under the same ID','Choice not saved. Try again.'],
 ar:['نسخ متعارضة','على جهازي','على الخادم','الاحتفاظ بنسختي','الاحتفاظ بنسخة الخادم','تم حذف السجل','تُحفظ النسختان حتى تختار','لا يمكن استعادة سجل محذوف بالمعرّف نفسه','لم يُحفظ الاختيار. حاول مرة أخرى.'],
 ru:['Конфликт версий','На моём устройстве','На сервере','Оставить мою версию','Оставить версию сервера','Запись удалена','Обе версии сохраняются до вашего выбора','Удалённую запись нельзя восстановить с тем же идентификатором','Выбор не сохранён. Повторите попытку.'],
 es:['Versiones en conflicto','En mi dispositivo','En el servidor','Conservar mi versión','Conservar versión del servidor','Registro eliminado','Se conservan ambas versiones hasta que elijas','Un registro eliminado no se puede restaurar con el mismo ID','No se guardó la elección. Inténtalo de nuevo.'],
 fr:['Versions en conflit','Sur mon appareil','Sur le serveur','Garder ma version','Garder la version du serveur','Entrée supprimée','Les deux versions sont conservées jusqu’à votre choix','Une entrée supprimée ne peut pas être restaurée avec le même identifiant','Choix non enregistré. Réessayez.'],
 pt:['Versões em conflito','No meu dispositivo','No servidor','Manter a minha versão','Manter a versão do servidor','Registo eliminado','As duas versões são mantidas até escolher','Um registo eliminado não pode ser restaurado com o mesmo ID','Escolha não guardada. Tente novamente.'],
 de:['Versionskonflikte','Auf meinem Gerät','Auf dem Server','Meine Version behalten','Serverversion behalten','Eintrag gelöscht','Beide Versionen bleiben bis zur Auswahl erhalten','Ein gelöschter Eintrag kann nicht mit derselben ID wiederhergestellt werden','Auswahl nicht gespeichert. Bitte erneut versuchen.']
};
export function mountConflicts(root,{owner,conflicts,lang,valid,onChoose}){
 root.replaceChildren();if(!valid()||!conflicts.length)return;
 const L=conflictLabels[lang]||conflictLabels.en,d=root.ownerDocument;
 const el=(tag,text)=>{const n=d.createElement(tag);n.textContent=text;return n};
 root.dir=['he','ar'].includes(lang)?'rtl':'ltr';
 root.append(el('h2',L[0]),el('p',L[6]));
 for(const c of conflicts){
  if(c.local?.user_id!==owner||c.remote?.user_id!==owner)continue;
  const article=d.createElement('article');article.className='card';
  const heading=el('h3',c.kind+' / '+c.record_id);article.append(heading);
  for(const [i,r] of [[1,c.local],[2,c.remote]]){
   article.append(el('h4',L[i]));const pre=el('pre',r.payload===null?L[5]:JSON.stringify(r.payload,null,2));pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';article.append(pre);
  }
  const status=el('p','');status.setAttribute('role','status');
  for(const [choice,label] of [['local',3],['remote',4]]){
   const button=el('button',L[label]);button.type='button';button.className='secondary';
   button.disabled=choice==='local'&&c.remote.payload===null&&c.local.payload!==null;
   button.addEventListener('click',async()=>{if(!valid()||button.disabled)return;const buttons=[...article.querySelectorAll('button')],disabled=buttons.map(x=>x.disabled);buttons.forEach(x=>x.disabled=true);try{await onChoose(structuredClone(c),choice);if(valid())article.remove()}catch(e){if(valid()){status.textContent=L[8];buttons.forEach((x,i)=>x.disabled=disabled[i])}}});
   article.append(button);
  }
  if(c.remote.payload===null&&c.local.payload!==null)article.append(el('p',L[7]));
  article.append(status);root.append(article);
 }
}
