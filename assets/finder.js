
'use strict';
const byId = id => document.getElementById(id);
const data = JSON.parse(byId('foliar-data').textContent);
const cropSelect = byId('crop'), diseaseSelect = byId('disease'), groupSelect = byId('frac'), query = byId('query');
const codes = {E:'Excellent',VG:'Very good',G:'Good',F:'Fair',P:'Poor',U:'Unknown',NL:'Not listed',NR:'Not recommended'};
function externalLink(url, label) {
  const link = document.createElement('a');
  link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
  link.textContent = label; link.setAttribute('aria-label',label+' (opens in a new tab)');
  return link;
}
function chooseCrop(initialDisease) {
  const crop = data.crops[cropSelect.value];
  const groups = [...new Set(crop.products.flatMap(p => p.frac.split(', ')))].sort((a,b) => a.localeCompare(b,'en',{numeric:true}));
  groupSelect.replaceChildren(new Option('All groups',''), ...groups.map(g => new Option(g,g)));
  diseaseSelect.replaceChildren(new Option('Product list only',''), ...Object.entries(crop.diseases).map(([id,name]) => new Option(name,id)));
  diseaseSelect.value = initialDisease || '';
  query.value = '';
  render();
}
function sourceLinks(crop, name, disease, diseaseId, term, group) {
  const cpn = new URL(data.source);
  cpn.searchParams.set('crop',crop.query);
  if (diseaseId) cpn.searchParams.set('problem',diseaseId);
  if (term) cpn.searchParams.set('name',term);
  if (group) cpn.searchParams.set('frac',group);
  byId('cpn-links').replaceChildren(externalLink(cpn.href,'View this search at CPN'),externalLink(crop.guide,name+' guide and footnotes'));
  regionalEvidence(name,diseaseId);
}
function textCell(tag, value) {const cell = document.createElement(tag);cell.textContent = value;return cell;}
function render() {
  const name = cropSelect.value, crop = data.crops[name];
  const diseaseId = diseaseSelect.value, disease = crop.diseases[diseaseId], group = groupSelect.value;
  const term = query.value.trim().toLowerCase();
  const matches = crop.products.filter(p => (!group || p.frac.split(', ').includes(group)) && (p.name+' '+p.ingredients).toLowerCase().includes(term));
  sourceLinks(crop,name,disease,diseaseId,term,group);
  const selected=regState.selected.size;
  byId('field-compare').disabled=!selected;
  byId('field-compare').textContent='Compare selected products ('+selected+')';
  const notes = [crop.note,crop.diseaseNotes?.[diseaseId]].filter(Boolean).join(' ');
  byId('note').textContent = notes; byId('note').hidden = !notes;
  const title = name+' · '+(disease || 'Foliar products');
  byId('results-title').textContent = title;
  byId('count').textContent = matches.length+' of '+crop.products.length+' products';
  const results = byId('results');
  if (!matches.length) {
    const empty = document.createElement('p');empty.className = 'empty';empty.textContent = 'No matches. Try a shorter product or ingredient name, or choose another FRAC group.';
    results.replaceChildren(empty);return;
  }
  const scroll = document.createElement('div');scroll.className='table-scroll';scroll.tabIndex=0;
  scroll.setAttribute('role','region');scroll.setAttribute('aria-label',title+' results');
  const table = document.createElement('table');
  const caption = table.createCaption();caption.textContent=title+' from the CPN Fungicide Efficacy Tool';caption.className='sr-only';
  const head = table.createTHead().insertRow();
  for (const heading of ['Product',...(disease?['CPN rating']:[]),'Active ingredients','FRAC']) {
    const cell = textCell('th',heading);cell.scope='col';head.append(cell);
  }
  const body = table.createTBody();
  for (const product of matches) {
    const row = body.insertRow();const nameCell=textCell('th',product.name);nameCell.scope='row';row.append(nameCell);
    const compare=fieldSelectionButton(product);
    if (compare) {nameCell.append(document.createElement('br'),compare);}
    if (disease) {
      const rating=product.ratings[diseaseId];const cell=row.insertCell();cell.className='rating';
      const meaning = rating.split('-').map((code,i) => i ? codes[code].toLowerCase() : codes[code]).join(' to ');
      cell.append(textCell('strong',meaning),textCell('span',rating));
    }
    row.append(textCell('td',product.ingredients),textCell('td',product.frac));
  }
  scroll.append(table);results.replaceChildren(scroll);
}
const seedEditions = {
  v2: {
    frame: byId('v2-frame'), source: 'seed-source-v2', path: 'seed/v2.html?embed',
    description: byId('seed-description').textContent,
    website: 'https://bzbradford.github.io/whats-on-your-seed-v2/',
    repository: 'https://github.com/bzbradford/whats-on-your-seed-v2',
    title: 'v2'
  },
  original: {
    frame: byId('seed-frame'), source: 'seed-source', path: 'seed/original.html',
    description: 'Explore the original seed catalog, ingredient and label guides, and printable fact sheet. Its snapshot includes four stored-grain registrations that v2 excludes.',
    website: 'https://cropprotectionnetwork.org/whats-on-your-seed-tool',
    repository: 'https://github.com/danieham-97/crop-protection-network/tree/master/seed-treatment-database',
    title: 'original seed tool'
  }
};
const v2RegistrationIds = new Set(JSON.parse(byId('v2-registration-ids').textContent));
const editionSelect = byId('seed-edition');
let seedAction = 0;

function seedMessage(message) {
  const status = byId('seed-status');
  status.textContent = message;
  status.hidden = !message;
}

function displaySeedEdition(key) {
  const current = seedEditions[key];
  editionSelect.value = key;
  for (const edition of Object.values(seedEditions)) edition.frame.hidden = edition !== current;
  byId('seed-description').textContent = current.description;
  const website = byId('seed-live'), source = byId('seed-provenance');
  website.href = current.website;
  website.textContent = key === 'v2' ? 'Open v2 website' : 'Open original website';
  source.href = current.repository;
  source.textContent = key === 'v2' ? 'View v2 source on GitHub' : 'View original source on GitHub';
  if (!current.ready) {
    current.ready = new Promise(resolve => {
      current.frame.addEventListener('load', resolve, {once: true});
      const embedded = byId(current.source);
      if (embedded) current.frame.srcdoc = JSON.parse(embedded.textContent);
      else current.frame.src = current.path;
    });
  }
  return current;
}

editionSelect.addEventListener('change', () => {
  seedAction++;
  seedMessage('');
  displaySeedEdition(editionSelect.value);
});

function waitForSeedControl(doc, selector) {
  const found = doc.querySelector(selector);
  if (found) return Promise.resolve(found);
  return new Promise(resolve => {
    const finish = element => { observer.disconnect(); clearTimeout(timer); resolve(element); };
    const observer = new MutationObserver(() => {
      const element = doc.querySelector(selector);
      if (element) finish(element);
    });
    const timer = setTimeout(() => finish(null), 10000);
    observer.observe(doc.documentElement, {childList:true, subtree:true, attributes:true});
  });
}

async function openSeedProduct(id) {
  const key = v2RegistrationIds.has(id) ? 'v2' : 'original';
  const token = ++seedAction;
  const edition = displaySeedEdition(key);
  showView('seed', true);
  seedMessage('Looking up EPA registration ' + id + '…');
  await edition.ready;
  if (token !== seedAction) return;
  const doc = edition.frame.contentDocument;
  const products = await waitForSeedControl(doc, '#tab-products');
  if (token !== seedAction) return;
  doc.querySelector('dialog[open] #close-dialog')?.click();
  products?.click();
  const input = await waitForSeedControl(doc, '#query');
  if (token !== seedAction) return;
  if (!input) {
    seedMessage('Open the ' + edition.title + ' website and search for EPA registration ' + id + '.');
    return;
  }
  // A previous search or crop filter could otherwise hide the requested registration.
  doc.getElementById('reset')?.click();
  await Promise.resolve();
  if (token !== seedAction) return;
  input.value = id;
  input.dispatchEvent(new Event('input', {bubbles:true}));
  input.focus();
  seedMessage('Searching the ' + edition.title + ' reference for EPA registration ' + id + '.');
}
function showView(name, focus=false, record=true) {
  if (record && location.protocol !== 'file:') {
    const url = new URL(location.href);
    if ((url.searchParams.get('tab') || 'catalog') !== name) {
      if (name === 'catalog') url.searchParams.delete('tab');
      else url.searchParams.set('tab', name);
      history.pushState(null, '', url);
    }
  }
  for(const view of allViews) {
    const active = name===view, tab=byId('tab-'+view);
    byId(view).hidden=!active;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
    if(active && focus)tab.focus();
  }
  if(name==='foliar') render();
  if(name==='seed') displaySeedEdition(editionSelect.value);
  else { seedAction++; seedMessage(''); }
}
const allViews=['catalog','foliar','seed','research'];
for(const view of allViews) byId('tab-'+view).addEventListener('click',()=>showView(view));
document.querySelector('[role=tablist]').addEventListener('keydown',event => {
  const key=event.key;
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;
  event.preventDefault();
  const index=allViews.indexOf(event.target.id.replace('tab-',''));
  const next=key==='Home'?allViews[0]:key==='End'?allViews.at(-1):allViews[(index+(key==='ArrowLeft'?-1:1)+allViews.length)%allViews.length];
  showView(next,true);
});
cropSelect.replaceChildren(...Object.keys(data.crops).map(name=>new Option(name,name)));
cropSelect.value='Soybean';
byId('source-date').textContent='Online tables retrieved '+new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(data.retrieved+'T12:00:00Z'))+'.';
cropSelect.addEventListener('change',()=>chooseCrop(''));diseaseSelect.addEventListener('change',render);groupSelect.addEventListener('change',render);query.addEventListener('input',render);
const regState = {data:null,byId:new Map(),seed:new Set(),rows:[],selected:new Set(),page:0,perPage:25,siteIndex:[],searchIndex:[],pestIndex:[],siteMatches:null};
const kinds = {Sec3:'Section 3',DP:'Distributor',SLN:'Section 24(c) special local need'};
const number = n => n.toLocaleString('en-US');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const norm = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const siteWords = value => norm(value).replace(/\bmaize\b/g,'corn').replace(/\bsoya\b/g,'soybean').replace(/ies\b/g,'y').replace(/[^a-z0-9]+/g,' ').trim();
const labelCase = s => s.slice(0,1).toUpperCase()+s.slice(1).toLowerCase();
const parent = p => p.kind==='DP' ? regState.byId.get(p.id.split('-').slice(0,2).join('-')) : null;
const categories = p => p.kind==='DP' ? (parent(p)?.cats || []) : p.cats;
const ingredients = p => p.kind==='DP' ? (parent(p)?.ai || []) : p.ai;
const ingredientText = p => ingredients(p).map(([pc,pct]) => regState.data.chemical[pc]+(pct==null?'':' ('+pct+'%)')).join(' · ');
const catText = p => categories(p).map(labelCase).join(' · ') || 'Not supplied';
const basis = p => p.kind==='DP' ? (parent(p)?'Related Section 3 registration '+parent(p).id:'Parent registration unavailable in active index') : 'Exact registration in PPIS';
function siteNames(p) {return regState.data.siteSets[p.si].map(i=>regState.data.sites[i]);}
const allSites = p => p.siteRaw || siteNames(p).join(' · ') || 'Not supplied';
const productUrl = p => p.kind==='Sec3' && /^\d+-\d+$/.test(p.id) ? 'https://ordspub.epa.gov/ords/pesticides/f?p=PPLS:102:::NO::P102_REG_NUM:'+encodeURIComponent(p.id) : 'https://ordspub.epa.gov/ords/pesticides/f?p=PPLS:1';
const fullLabel = p => p.pdf ? 'https://www3.epa.gov/pesticides/chem_search/ppls/'+p.pdf : '';
const coverageButton = document.querySelector('.method-link');
coverageButton.addEventListener('click',()=>{byId('coverage').open=true;});

async function loadRegistry(){
  try {
    const embedded = byId('registry-gzip');
    const bytes = embedded
      ? Uint8Array.from(atob(embedded.textContent.trim()), ch => ch.charCodeAt(0))
      : new Uint8Array(await (await getSiteFile('data/registrations.gz')).arrayBuffer());
    const blob = new Blob([bytes]);
    const stream = bytes[0] === 31 && bytes[1] === 139
      ? blob.stream().pipeThrough(new DecompressionStream('gzip')) : blob.stream();
    const d = await new Response(stream).json();
    regState.data=d;
    for(const p of d.products)regState.byId.set(p.id,p);
    regState.seed=new Set(d.seedIds);
    byId('catalog-scope').textContent=d.meta.categories.length+' EPA product categories · '+number(d.sites.length)+' indexed crop and use-site descriptions';
    const missingSites=d.products.filter(p=>!d.siteSets[p.si].length&&!p.siteRaw).length;
    regState.missingSites=missingSites;updateDates();
    byId('missing-sites').textContent=number(missingSites)+' registrations have no site listed in the included files. Find them by name, ingredient, or EPA number. The seed tab includes both v2 and the original edition.';
    regState.siteIndex=d.sites.map(siteWords);regState.pestIndex=d.pests.map(norm);
    regState.searchIndex=d.products.map(p=>norm([p.id,p.name,p.aliases,p.company,...ingredients(p).map(([pc])=>pc+' '+d.chemical[pc])].join(' ')));
    const cat=byId('category-query');
    const family=document.createElement('optgroup');family.label='Broad category searches';
    for(const [label,term] of [['Herbicides','herbicide'],['Insecticides','insecticide'],['Fungicides','fungicide'],['Fumigants','fumigant']])family.append(new Option(label,'family:'+term));
    cat.append(family);
    const exact=document.createElement('optgroup');exact.label='Exact EPA product categories';
    for(const c of d.meta.categories)exact.append(new Option(labelCase(c),c));
    cat.append(exact,new Option('Category not supplied','missing'));
    for(const t of d.meta.technologies)byId('tech-query').append(new Option(t,t));
    byId('tech-query').append(new Option('Technology not supplied','missing'));
    regSearch();render();
  } catch(e) {byId('registry-count').textContent='The registration index could not open. '+(typeof DecompressionStream!=='function'?'Use a current browser to read the compressed index.':'Reload the page to retry the data download.');}
}

function regSearch(){
  if(!regState.data)return;
  const d=regState.data, site=siteWords(byId('site-query').value), parts=site.split(' ').filter(Boolean);
  const product=norm(byId('product-query').value), cat=byId('category-query').value;
  const tech=byId('tech-query').value, kind=byId('kind-query').value, terms=pestTerms(byId('pest-query').value);
  const siteHits=site ? regState.siteIndex.map(s=>parts.every(word=>s.includes(word))) : null;
  const poolHits=siteHits ? d.siteSets.map(set=>set.some(i=>siteHits[i])) : null;
  regState.siteMatches=siteHits;
  const gap=byId('crop-gap');
  gap.hidden=!site;
  gap.querySelector('span').textContent=number(regState.missingSites)+' registrations have no indexed use site and cannot appear in a crop-only search.';
  const suggestions=byId('site-options');suggestions.replaceChildren();
  if(siteHits) {
    let count=0;
    for(let i=0;i<siteHits.length&&count<24;i++)if(siteHits[i]){suggestions.append(new Option(d.sites[i]));count++;}
  }
  const exactContext=queryContext();
  regState.rows=d.products.filter((p,i)=>{
    if(kind && p.kind!==kind)return false;
    if(tech && (tech==='missing' ? !!p.tech : p.tech!==tech))return false;
    if(product && !regState.searchIndex[i].includes(product))return false;
    if(terms.length && !terms.some(t=>regState.pestIndex[p.pe].includes(t))) {
      if (!reviewedLabel(p,exactContext)) return false;
    }
    if(poolHits && !poolHits[p.si] && !(p.siteRaw && siteWords(p.siteRaw).includes(site)))return false;
    if(!cat)return true;
    const cats=categories(p);
    if(cat==='missing')return !cats.length;
    if(cat.startsWith('family:'))return cats.some(c=>c.includes(cat.slice(7).toUpperCase()));
    return cats.includes(cat);
  });
  regState.page=0;renderRegPage();
}
function pageRows(){
  const first=regState.page*regState.perPage;return regState.rows.slice(first,first+regState.perPage);
}
function matchedSites(p) {
  const d=regState.data, hits=regState.siteMatches;
  const ids=d.siteSets[p.si].filter(i=>!hits || hits[i]);
  if (ids.length) return ids.slice(0,2).map(i=>d.sites[i]).join(' · ')+(ids.length>2?' · +'+number(ids.length-2)+' more':'');
  if (!p.siteRaw) return 'Not supplied';
  if (!hits) return 'See source site text';
  const search=siteWords(byId('site-query').value);
  const sections=p.siteRaw.split(/;| · |\n/);
  const match=sections.find(section=>siteWords(section).includes(search)) || p.siteRaw;
  const position=norm(match).indexOf(norm(byId('site-query').value));
  const start=Math.max(0,position-55);
  return (start?'…':'')+match.slice(start,start+230).trim()+(match.length>start+230?'…':'');
}
function renderRegPage(){
  const count=regState.rows.length,d=regState.data,rows=pageRows(),pages=Math.ceil(count/regState.perPage);
  byId('registry-count').textContent=number(count)+' of '+number(d.products.length)+' registrations';
  byId('export-reg').disabled=!count;
  byId('prev-reg').disabled=!regState.page;byId('next-reg').disabled=regState.page+1>=pages;
  byId('page-reg').textContent=count?'Page '+number(regState.page+1)+' of '+number(pages):'';
  if(!count){byId('registry-list').innerHTML='<p class="empty">No matching registrations. Try a shorter crop or product name, search a crop group, or clear a filter.</p>';return;}
  const html=rows.map(p=>{
    const label=matchedSites(p);
    const cats=catText(p);
    return `<tr><td><input type="checkbox" aria-label="Compare ${esc(p.name)}, ${esc(p.id)}" data-compare-id="${esc(p.id)}" ${regState.selected.has(p.id)?'checked':''}></td>
    <th scope="row"><button type="button" class="product-open" data-product-id="${esc(p.id)}">${esc(p.name)}</button><span class="reg-small">${esc(p.id)} · ${esc(kinds[p.kind])}</span></th>
    <td>${esc(cats)}${p.kind==='DP'&&categories(p).length?'<span class="reg-small">Parent product category</span>':''}</td>
    <td class="site-sample">${esc(label)}${resultsBasis(p)}</td></tr>`;
  }).join('');
  byId('registry-list').innerHTML=`<div class="table-scroll" tabindex="0" role="region" aria-label="Pesticide search results"><table class="reg-table"><caption class="sr-only">Registrations matching the selected filters</caption><thead><tr><th scope="col">Compare</th><th scope="col">Product and EPA number</th><th scope="col">Pesticide category</th><th scope="col">${regState.siteMatches?'Matching use sites':'Indexed use sites'}</th></tr></thead><tbody>${html}</tbody></table></div>`;
}
const dialog=byId('reg-dialog');let lastRegButton=null;
function linkMarkup(href,label){return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;}
function labelLinks(p){
  const links=[linkMarkup(productUrl(p),p.kind==='Sec3'?'EPA label history':'EPA label search · enter '+p.id)];
  if(p.pdf)links.unshift(linkMarkup(fullLabel(p),'Open EPA label PDF'));
  return links.join(' · ');
}
function longDetails(label,text){
  return '<details><summary>'+esc(label)+'</summary><div class="long-text" tabindex="0">'+esc(text || 'Not supplied')+'</div></details>';
}
function openDialog(title,html){
  if(!dialog.open)lastRegButton=document.activeElement;byId('dialog-title').textContent=title;byId('dialog-content').innerHTML=html;if(!dialog.open)dialog.showModal();
}
function showRecord(id){
  const p=regState.byId.get(id);if(!p)return;
  const facts=[
    ['EPA number',p.id],['Registration',kinds[p.kind]+(p.kind==='SLN'?' · '+p.id.slice(0,2):'')],
    ['Company',p.company||'Not supplied'],['Product category',catText(p)],['Pesticide technology',p.tech||'Not supplied'],
    ['Active ingredients',ingredientText(p)||'Not supplied'],['Ingredient and category source',basis(p)],['Signal word',p.signal||'Not supplied'],['EPA restricted-use flag',({T:'Yes',F:'No'})[p.rup]||'Not supplied']
  ];
  if(p.first)facts.push(['PPIS approval date',p.first]);
  const note=p.kind==='DP'?'Distributor sites, pests, company, technology and hazard fields come from its own matching APPRIL row where available. Verify the marketed distributor label.':p.kind==='SLN'?'This registration is specific to the state identified by the first two letters of its EPA number.':'The product registration and indexed uses come from the active PPIS Section 3 file.';
  const meta=regState.data.meta;
  const source='<p class="reg-small">'+esc(note)+' PPIS file dated '+esc(meta.ppisDate)+'. APPRIL workbook created '+esc(meta.apprilCreated)+'.</p>';
  const ctx=queryContext(), evidence=evidenceFor(p,ctx);
  const match='<section class="review-note"><h3>Evidence for this search</h3>'+
    (regState.siteMatches?'<p>Matching EPA use site · '+esc(matchedSites(p))+'</p>':'')+
    resultsBasis(p)+(!(regState.siteMatches && pestTerms(byId('pest-query').value).length)?'<p>'+labelEvidence(p,ctx)+'</p>':'')+
    (!selectedState?'<p>'+esc(stateFact(p))+'</p>':'')+(contextName(ctx)?'<p>'+esc(evidence.text)+' '+esc(evidence.note)+'</p>'+studiesMarkup(ctx,p):'')+'</section>';
  const seedEdition = v2RegistrationIds.has(id) ? 'v2 seed reference' : regState.seed.has(id) ? 'original seed reference' : '';
  const jump=seedEdition ? '<button type="button" id="open-seed-match" class="reg-jump">Find '+esc(id)+' in the '+seedEdition+'</button>' : '';
  openDialog(p.name,'<p>'+labelLinks(p)+'</p><dl class="fact-grid">'+facts.map(([key,val])=>'<dt>'+esc(key)+'</dt><dd>'+esc(val)+'</dd>').join('')+'</dl>'+match+
    longDetails('All indexed crops and use sites',allSites(p))+longDetails('EPA pest index',regState.data.pests[p.pe])+longDetails('Alternate product names',p.aliases)+source+jump);
  if(jump)byId('open-seed-match').onclick=()=>{dialog.close();openSeedProduct(id);};
}
function setCompare(id,checked){
  if(checked && regState.selected.size>=4&&!regState.selected.has(id)){
    byId('registry-count').textContent='Four products selected. Remove a product before adding another.';return false;
  }
  if(checked)regState.selected.add(id);else regState.selected.delete(id);
  const n=regState.selected.size;byId('compare-reg').disabled=!n;byId('compare-reg').textContent='Compare ('+n+')';return true;
}
function showComparison(){
  const products=[...regState.selected].map(id=>regState.byId.get(id));if(!products.length)return;
  const fields=[['EPA number',p=>p.id],['Registration type',p=>kinds[p.kind]],['Company',p=>p.company],['Category',catText],['Technology',p=>p.tech],['Active ingredients',ingredientText],['Ingredient and category source',basis],['Signal word',p=>p.signal],['Restricted-use flag',p=>({T:'Yes',F:'No'})[p.rup]],['Indexed use sites',allSites]];
  const ctx=comparisonContext || queryContext();
  const rows=fields.map(([field,get])=>'<tr><th scope="row">'+esc(field)+'</th>'+products.map(p=>'<td><div'+(field==='Indexed use sites'?' class="long-text" tabindex="0"':'')+'>'+esc(get(p)||'Not supplied')+'</div></td>').join('')+'</tr>').join('');
  openDialog('Compare pesticide registrations',picker(ctx)+'<div class="table-scroll" tabindex="0" role="region" aria-label="Product comparison"><table class="compare-table"><caption class="sr-only">Selected products</caption><thead><tr><th scope="col">Product fact</th>'+products.map(p=>'<th scope="col">'+esc(p.name)+'</th>').join('')+'</tr></thead><tbody>'+rows+compareFieldRows(products,ctx)+'<tr><th scope="row">Labels</th>'+products.map(p=>'<td>'+labelLinks(p)+'</td>').join('')+'</tr></tbody></table></div><p class="reg-small">Compare exact labels for crop-specific directions. PPIS active files dated '+esc(regState.data.meta.ppisDate)+', supplemented by APPRIL.</p><button type="button" id="export-comparison" class="reg-jump">Export selected CSV</button> <button type="button" id="clear-comparison" class="reg-jump">Clear comparison</button>');
  wireComparison();
  byId('export-comparison').onclick=()=>exportReg(products,byId('export-comparison'),'US-pesticide-comparison.csv');
  byId('clear-comparison').onclick=()=>{for(const id of [...regState.selected])setCompare(id,false);dialog.close();renderRegPage();byId('registry-count').focus();render();};
}
function csvCell(x){
  let s=String(x??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';
}
async function exportReg(rows,btn,filename){
  const originalTitle=btn.textContent,parts=['\uFEFF'];
  btn.disabled=true;btn.textContent='Exporting…';
  const isComparison=filename==='US-pesticide-comparison.csv';
  const ctx=isComparison?(comparisonContext||queryContext()):queryContext();
  const header=['EPA number','Product','Registration type','Company','EPA categories','Technology (APPRIL)','Active ingredients','Ingredient and category source','EPA use sites','Signal word','Restricted-use flag','EPA label lookup','EPA label PDF','PPIS file date','APPRIL workbook creation date'];
  if(isComparison) header.push('Evidence crop','Evidence disease','CPN rating','CPN notes','CPN guide','State','State status','Reviewed label page','Field study');
  parts.push(header.map(csvCell).join(',')+'\r\n');
  try{
    for(let i=0;i<rows.length;i+=500){
      parts.push(rows.slice(i,i+500).map(p=>[p.id,p.name,kinds[p.kind],p.company,catText(p),p.tech,ingredientText(p),basis(p),allSites(p),p.signal,({T:'Yes',F:'No'})[p.rup]||'Not supplied',productUrl(p),fullLabel(p),regState.data.meta.ppisDate,regState.data.meta.apprilCreated,...(isComparison?[ctx.crop,contextName(ctx),evidenceFor(p,ctx).text,evidenceFor(p,ctx).note,evidenceFor(p,ctx).link||'',selectedState,stateFact(p),reviewedLabel(p,ctx)?fullLabel(p)+'#page='+reviewedLabel(p,ctx).page:'',studyFor(ctx)?.programs.some(x=>x.registrations.includes(p.id))?studyFor(ctx).url:'']:[])].map(csvCell).join(',')).join('\r\n')+'\r\n');
      if(i%5000===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    const url=URL.createObjectURL(new Blob(parts,{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }finally{btn.textContent=originalTitle;btn.disabled=btn.id==='export-reg' && !regState.rows.length;}
}
let regTimer;
for(const id of ['site-query','product-query','pest-query'])byId(id).addEventListener('input',()=>{clearTimeout(regTimer);regTimer=setTimeout(regSearch,110);});
for(const id of ['category-query','tech-query','kind-query'])byId(id).addEventListener('change',regSearch);
byId('clear-all').onclick=()=>{clearTimeout(regTimer);for(const id of ['site-query','product-query','pest-query','category-query','tech-query','kind-query'])byId(id).value='';regSearch();byId('site-query').focus();};
byId('registry-list').addEventListener('click',e=>{const b=e.target.closest('[data-product-id]');if(b)showRecord(b.dataset.productId);});
byId('registry-list').addEventListener('change',e=>{if(e.target.dataset.compareId&&!setCompare(e.target.dataset.compareId,e.target.checked))e.target.checked=false;});
byId('prev-reg').onclick=()=>{regState.page--;renderRegPage();};byId('next-reg').onclick=()=>{regState.page++;renderRegPage();};
byId('compare-reg').onclick=()=>{comparisonContext=queryContext();showComparison();};byId('export-reg').onclick=()=>exportReg(regState.rows.slice(),byId('export-reg'),'US-pesticide-registrations.csv');
byId('dialog-close').onclick=()=>dialog.close();
byId('dialog-print').onclick=()=>{const details=[...dialog.querySelectorAll('details')],states=details.map(d=>d.open);details.forEach(d=>d.open=true);try{window.print();}finally{details.forEach((d,i)=>d.open=states[i]);}};
dialog.addEventListener('close',()=>{if(!byId('catalog').hidden&&lastRegButton?.isConnected)lastRegButton.focus();});
function readView() {
  const initial = new URLSearchParams(location.search).get('tab');
  showView(allViews.includes(initial) ? initial : 'catalog', false, false);
}
window.addEventListener('popstate', readView);
document.querySelectorAll('[data-start]').forEach(button => {
  button.addEventListener('click', () => {
    showView(button.dataset.start, true);
    byId('tab-' + button.dataset.start).scrollIntoView({block:'start'});
  });
});
async function getSiteFile(path) {
  const revision=document.documentElement.dataset.publication;
  if (revision && /^assets\/finder\.(js|css)$/.test(path)) path=path.replace('finder.', 'finder.'+revision+'.');
  if (revision && path==='index.html') path='index.'+revision+'.html';
  const url=new URL(path, document.baseURI);
  if (revision) url.searchParams.set('rev',revision);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + path);
  return response;
}
// Registration facts, research citations and label reviews have different scopes.
const sources = {extension:null, handbooks:null, trials:null, reviewed:null, status:null};
const sourceFiles = {extension:'extension',handbooks:'handbooks',trials:'trials',reviewed:'reviewed-evidence',status:'epa-status'};
let selectedState = '', researchPage = 0, comparisonContext = null;
const sourceFailures = new Set();

async function loadEvidenceData() {
  await Promise.all(Object.entries(sourceFiles).map(async ([key, file]) => {
    try {
      const embedded = byId('embedded-' + key);
      sources[key] = embedded ? JSON.parse(embedded.textContent) : await (await getSiteFile('data/' + file + '.json')).json();
    } catch { sourceFailures.add(key); }
  }));
  for (const select of document.querySelectorAll('[data-state]')) {
    for (const [code,name] of Object.entries(sources.extension?.states || {}).sort((a,b)=>a[1].localeCompare(b[1]))) {
      select.append(new Option(name,code));
    }
    select.addEventListener('change', () => setState(select.value));
  }
  setState(selectedState);
  if (regState.data) regSearch();
  updateDates();
}
function setState(code) {
  selectedState = code;
  document.querySelectorAll('[data-state]').forEach(select => {select.value=code;});
  const d=sources.extension;
  const links=[];
  if (code && d) {
    if (d.agencies[code]) links.push(linkMarkup(d.agencies[code], 'State pesticide regulator'));
    links.push(linkMarkup('https://www.npirs.org/state/', 'Look up state registration'));
    if (d.programs[code]) links.push(linkMarkup(d.programs[code], 'State Extension program'));
  }
  for (const box of document.querySelectorAll('.state-links')) box.innerHTML=links.join(' ');
  researchPage=0;
  renderResearch();
  render();
  if (regState.data) renderRegPage();
}
function updateDates() {
  const meta=regState.data?.meta;
  if (!meta) return;
  const status=sources.status;
  const checked=status && status.ppisPublished===meta.ppisDate && status.apprilCreated===meta.apprilCreated ? status.lastChecked : meta.retrieved;
  byId('source-currency').textContent='EPA PPIS source published '+meta.ppisDate+' · APPRIL workbook created '+meta.apprilCreated+' · Finder last successfully checked '+checked+'.';
}
function stateFact(p) {
  if (!selectedState) return 'Choose a state to check its registration records.';
  const region=sources.extension?.states[selectedState] || selectedState;
  if (p.kind==='SLN') return (p.id.slice(0,2)===selectedState ? 'EPA special local need record for '+region+'.' : 'Special local need record for '+p.id.slice(0,2)+'.')+' Confirm current state status.';
  return region+' · State status unverified.';
}
const pestSynonyms = {
  'white mold':['white mold','white mould','sclerotinia sclerotiorum','sclerotinia stem rot'],
  'frogeye leaf spot':['frogeye leaf spot','cercospora sojina']
};
function pestTerms(input) {
  const term=norm(input);
  if (!term) return [];
  return Object.values(pestSynonyms).find(words=>words.includes(term)) || [term];
}
function queryContext() {
  const site=siteWords(byId('site-query').value);
  const crop=Object.keys(data.crops).find(c=>[norm(c),norm(c)+'s'].includes(site)) || '';
  const terms=pestTerms(byId('pest-query').value);
  const disease=crop && Object.entries(data.crops[crop].diseases).find(([,name])=>terms.includes(norm(name)))?.[0];
  return {crop,disease:disease || ''};
}
function contextName(ctx) {return data.crops[ctx.crop]?.diseases[ctx.disease] || '';}
function linkedProduct(p) {
  const m=sources.reviewed?.matches[p.id];
  if (!m || !Array.isArray(p.ai)) return '';
  const signature=p.ai.slice().sort((a,b)=>a[0].localeCompare(b[0]));
  return JSON.stringify(signature)===JSON.stringify(m.formula) ? m.cpnName : '';
}
function evidenceFor(p,ctx) {
  const crop=data.crops[ctx.crop], disease=contextName(ctx);
  if (!crop || !disease) return {text:'Choose a CPN crop and disease to see a rating.',note:''};
  if (!sources.reviewed) return {text:'Product evidence unavailable.',note:''};
  const formulation=linkedProduct(p);
  const row=formulation && crop.products.find(r=>r.name===formulation && norm(r.ingredients)===norm(sources.reviewed.matches[p.id].cpnIngredients));
  const code=row?.ratings[ctx.disease];
  if (!code) return {text:'No published rating found for this exact registration in the linked CPN data.',note:''};
  return {text:code.split('-').map(k=>codes[k] || k).join(' to ')+' ('+code+') · '+row.name,
    note:[crop.note,crop.diseaseNotes?.[ctx.disease]].filter(Boolean).join(' '),link:crop.guide};
}
function reviewedLabel(p,ctx) {
  const r=sources.reviewed?.labels[p.id];
  if (!r || !p.pdf || r.file!==p.pdf || r.crop!==ctx.crop || norm(r.disease)!==norm(contextName(ctx))) return null;
  return r;
}
function labelEvidence(p,ctx) {
  const r=reviewedLabel(p,ctx);
  if (!r) return 'Crop–pest use unverified. '+linkMarkup(fullLabel(p)||productUrl(p),'Check EPA label');
  if (r.stateNotes?.[selectedState]) return esc(r.stateNotes[selectedState])+' '+linkMarkup(fullLabel(p)+'#page='+r.page,'Reviewed label, PDF p. '+r.page);
  return linkMarkup(fullLabel(p)+'#page='+r.page,'Confirmed on reviewed label · PDF p. '+r.page)+' · '+esc(r.note)+' <small>Reviewed '+esc(r.reviewed)+'.</small>';
}
function resultsBasis(p) {
  const terms=pestTerms(byId('pest-query').value);
  const pest=terms.length ? regState.data.pests[p.pe].split(/ · |,\s*/).filter(x=>terms.some(t=>norm(x).includes(t))).slice(0,2).join(' · ') : '';
  const parts=[];
  if (pest) parts.push('EPA pest index: '+esc(pest));
  if (regState.siteMatches && terms.length) parts.push(labelEvidence(p,queryContext()));
  if (selectedState) parts.push(esc(stateFact(p)));
  return parts.length?'<span class="match-note">'+parts.join('<br>')+'</span>':'';
}
function studyFor(ctx) {return ctx.crop==='Soybean' && contextName(ctx)==='White mold' ? sources.reviewed?.study : null;}
function studiesMarkup(ctx,p) {
  const study=studyFor(ctx);
  if (!sources.reviewed) return '';
  const reg=p?.id;
  const measures=reg && study ? study.programs.filter(x=>x.registrations.includes(reg) && linkedProduct(p)) : [];
  const lines=[];
  if (study && (!p || measures.length)) {
    lines.push(linkMarkup(study.url,study.title)+' · '+esc(study.years)+' · '+study.siteYears+' site-years across '+study.states.join(', ')+'. Pooled findings across study states.');
    for (const m of measures) lines.push(esc(m.name)+' · estimated yield difference '+esc(m.yieldDelta)+' bu/ac and disease index difference '+esc(m.dixDelta)+' points versus untreated plots. See Table 3 for the treatment program and uncertainty.');
  }
  for (const trial of sources.reviewed.localTrials) {
    if (trial.crop!==ctx.crop || (trial.disease && trial.disease!==contextName(ctx)) || (selectedState && !trial.states.includes(selectedState)) || (reg && (!trial.ids.includes(reg) || !linkedProduct(p)))) continue;
    lines.push(linkMarkup(trial.url,trial.name)+' · '+esc(trial.location)+' · '+esc(trial.years)+'. '+esc(trial.summary||''));
  }
  return lines.length?'<ul class="study-facts">'+lines.map(l=>'<li>'+l+'</li>').join('')+'</ul>':'';
}
function regionalEvidence(crop,disease) {
  const ctx={crop,disease};
  const area=selectedState ? sources.extension?.states[selectedState] : 'U.S.';
  const reg=byId('regional-trials');
  reg.innerHTML=studiesMarkup(ctx) || '<p>Search '+esc(area||'regional')+' crop profiles and trial reports below.</p>';
  if (selectedState==='ND' && ['Soybean','Wheat','Corn'].includes(crop)) reg.innerHTML+=linkMarkup('https://apps.extension.ndsu.edu/pest_app/?crop='+encodeURIComponent(crop),'Open '+crop.toLowerCase()+' at NDSU');
}
function compareFieldRows(products,ctx) {
  const fields=[
    ['CPN rating',p=>{const r=evidenceFor(p,ctx);return esc(r.text)+(r.link?' · '+linkMarkup(r.link,'CPN guide'):'');}],
    ['CPN rating notes',p=>esc(evidenceFor(p,ctx).note || '—')],
    ['Label evidence',p=>labelEvidence(p,ctx)],
    ['State status',p=>esc(stateFact(p))],
    ['Field research',p=>studiesMarkup(ctx,p) || 'No matched trial result in the reviewed collection.']
  ];
  return fields.map(([key,value])=>'<tr><th scope="row">'+key+'</th>'+products.map(p=>'<td>'+value(p)+'</td>').join('')+'</tr>').join('');
}
function picker(ctx) {
  const options=(pairs,value)=>pairs.map(([k,v])=>'<option value="'+esc(k)+'"'+(k===value?' selected':'')+'>'+esc(v)+'</option>').join('');
  return '<div class="evidence-pickers"><label>CPN crop<select id="compare-crop">'+options([['','Choose crop'],...Object.keys(data.crops).map(c=>[c,c])],ctx.crop)+'</select></label><label>CPN disease<select id="compare-disease">'+options([['','Choose disease'],...Object.entries(data.crops[ctx.crop]?.diseases||{})],ctx.disease)+'</select></label></div>';
}
function wireComparison() {
  const crop=byId('compare-crop'), disease=byId('compare-disease');
  const refresh=(id)=>{comparisonContext={crop:crop.value,disease:id==='compare-crop'?'':disease.value};showComparison();byId(id).focus();};
  crop.onchange=()=>refresh(crop.id);
  disease.onchange=()=>refresh(disease.id);
}
function fieldSelectionButton(product) {
  const reg=regState.data && Object.keys(sources.reviewed?.matches||{}).find(id=>{
    const r=regState.byId.get(id);
    return r && linkedProduct(r)===product.name && norm(product.ingredients)===norm(sources.reviewed.matches[id].cpnIngredients);
  });
  if (!reg) return null;
  const b=document.createElement('button');
  b.type='button';b.className='field-toggle';b.dataset.fieldId=reg;
  b.setAttribute('aria-pressed',String(regState.selected.has(reg)));
  b.textContent=regState.selected.has(reg)?'Selected':'Compare';
  b.setAttribute('aria-label','Compare '+product.name+' · '+reg);
  b.onclick=()=>{if(setCompare(reg,!regState.selected.has(reg))){byId('field-selection').textContent='';render();}else byId('field-selection').textContent='Four products selected. Remove one to add another.';};
  return b;
}
function researchCollection(kind, match, regionPattern) {
  const d=sources.extension, t=sources.trials, review=sources.reviewed;
  let items=[], source='', scope='';
  if (kind==='guides' && d) {
    source=linkMarkup(d.sources.ipm,'National IPM Database')+' · checked '+esc(d.checked);
    items=d.reports.filter(r=>(!selectedState||r.states.includes(selectedState)) && match([r.crop,r.title,r.kind,r.region].join(' ')))
      .map(r=>[r.title,r.url,['National IPM Database',r.kind,r.year||'Year not supplied',r.states.join(', '),r.crop].join(' · ')]);
  } else if (kind==='partners' && d) {
    source=linkMarkup(d.sources.nifa,'USDA NIFA land-grant directory')+' · checked '+esc(d.checked);
    items=d.partners.filter(r=>(!selectedState||r.state===selectedState) && match(r.name+' '+r.kind+' '+(d.states[r.state]||'')))
      .map(r=>[r.name,r.url,'USDA NIFA · '+r.kind+' · '+(d.states[r.state]||r.state)]);
  } else if (kind==='handbooks' && sources.handbooks) {
    source='Regional Extension handbooks';
    scope='Each chapter links to the publisher. The date records when the finder checked that index.';
    for (const book of Object.values(sources.handbooks)) {
      if (selectedState && !book.states.includes(selectedState)) continue;
      for (const [title, url, topic] of book.items) {
        if (match([title, book.name, topic].join(' '))) items.push([title, url,
          [book.name, topic, book.states.join(', '), 'Checked '+book.checked, book.note].filter(Boolean).join(' · ')]);
      }
    }
    items.sort((a,b)=>a[0].localeCompare(b[0]));
  } else if (t?.journals?.[kind]) {
    const journal=t.journals[kind];
    source=linkMarkup(journal.publisher,journal.name)+' · Crossref publication metadata checked '+esc(t.checked);
    scope='Years are publication years. State filtering matches an explicit state name in a title. Select all regions to search every title, including international publications. Read the paper for the site, trial year and results.';
    items=journal.items.filter(([title])=>(!selectedState || regionPattern?.test(title)) && match(title))
      .map(([title,year,doi])=>[title,'https://doi.org/'+doi,'Published '+year+' · '+journal.name]);
  } else if (kind==='studies' && review) {
    source='Reviewed field evidence · linked reports include trial years and locations';
    const s=review.study;
    items=[[s.title,s.url,s.years+' · '+s.states.join(', ')+' · '+s.siteYears+' site-years',s.states,'Soybean white mold'],...review.localTrials.map(r=>[r.name,r.url,r.years+' · '+r.location+' · '+(r.summary||r.disease),r.states,r.crop+' '+r.disease])]
      .filter(r=>(!selectedState||r[3].includes(selectedState)) && match(r[0]+' '+r[4]+' '+r[2]));
  } else {
    scope=sourceFailures.size?'This collection could not be loaded. Reload the page to retry.':'Loading the source collection…';
  }
  return {items, source, scope};
}
function renderResearch() {
  const select=byId('research-type');
  const all=select.value==='all';
  const words=norm(byId('research-query').value).split(/\s+/).filter(Boolean);
  const match=text=>words.every(word=>norm(text).includes(word));
  const region=sources.extension?.states[selectedState];
  const outside=new URL('https://extension.org/search_gcse/');
  const outsideQuery=[byId('research-query').value.trim(),region].filter(Boolean).join(' ');
  if (outsideQuery) outside.searchParams.set('q',outsideQuery);
  byId('extension-web-search').href=outside.href;
  const regionPattern=region ? new RegExp('\\b'+region+'\\b','i') : null;
  const options=[...select.options].filter(option=>option.value!=='all' && (all || option.selected));
  const groups=options.map(option=>({...researchCollection(option.value,match,regionPattern),option}));
  let items=groups[0]?.items || [];
  const summary=byId('research-breakdown');
  summary.replaceChildren();
  if (all) {
    const shown=groups.filter(group=>group.items.length);
    items=[];
    const longest=Math.max(0,...shown.map(group=>group.items.length));
    for (let i=0; i<longest; i++) {
      for (const group of shown) if (group.items[i]) items.push(group.items[i]);
    }
    for (const group of shown) {
      const button=document.createElement('button');
      button.type='button';
      button.className='link-button';
      button.textContent=group.option.text+' ('+number(group.items.length)+')';
      button.onclick=()=>{select.value=group.option.value;researchPage=0;renderResearch();select.focus();};
      summary.append(button);
    }
    const problem=groups.find(group=>!group.source);
    byId('research-coverage').textContent=(problem?problem.scope+' ':'')+
      'Journal matches use publication titles and years. A state in a title is a search clue. Reviewed field studies identify trial locations and field years.';
  } else {
    const {source,scope}=groups[0];
    byId('research-coverage').innerHTML=source+(scope?' '+esc(scope):'');
  }
  byId('research-count').textContent=number(items.length)+(items.length===1?' matching record':' matching records');
  const pages=Math.max(1,Math.ceil(items.length/15));
  researchPage=Math.min(researchPage,pages-1);
  byId('research-items').innerHTML=items.length?'<ul class="research-list">'+items.slice(15*researchPage,15*(researchPage+1)).map(([title,url,info])=>'<li>'+linkMarkup(url,title)+'<span class="reg-small">'+esc(info)+'</span></li>').join('')+'</ul>':'<p>No matching indexed records. Try a broader location or another source collection.</p>';
  byId('research-page').textContent=items.length?'Page '+(researchPage+1)+' of '+pages:'';
  byId('research-prev').disabled=researchPage===0;byId('research-next').disabled=researchPage+1>=pages;
}
byId('research-query').oninput=byId('research-type').onchange=()=>{researchPage=0;renderResearch();};
byId('research-prev').onclick=()=>{researchPage--;renderResearch();};
byId('research-next').onclick=()=>{researchPage++;renderResearch();};
byId('find-research').onclick=()=>{
  byId('research-query').value=cropSelect.value;byId('research-type').value='all';
  researchPage=0;showView('research',true);renderResearch();
};
byId('switch-product').onclick=()=>{
  byId('clear-all').click();byId('product-query').focus();
};
byId('field-compare').onclick=()=>{
  comparisonContext={crop:cropSelect.value,disease:diseaseSelect.value};showComparison();
};

chooseCrop('15');
readView();
loadRegistry();
loadEvidenceData();


// Build a single-file download from the same assets served by Pages.
const offlineButton = byId('download-offline');
offlineButton.hidden = location.protocol === 'file:' || Boolean(byId('registry-gzip'));
async function readDataUrl(response) {
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
async function getOfflineEdition() {
  const status = byId('download-status');
  offlineButton.disabled = true;
  status.textContent = 'Preparing the offline edition…';
  try {
    const [markup, css, js, logo, font, registry, v2, original, savedSources] = await Promise.all([
      getSiteFile('index.html').then(r=>r.text()),
      getSiteFile('assets/finder.css').then(r=>r.text()),
      getSiteFile('assets/finder.js').then(r=>r.text()),
      getSiteFile('assets/cpn-logo-2022.png').then(readDataUrl),
      getSiteFile('assets/roboto-condensed.ttf').then(readDataUrl),
      getSiteFile('data/registrations.gz').then(readDataUrl),
      getSiteFile('seed/v2.html').then(r=>r.text()),
      getSiteFile('seed/original.html').then(r=>r.text()),
      Promise.all(Object.entries(sourceFiles).map(async ([key,file])=>['embedded-'+key,await (await getSiteFile('data/'+file+'.json')).text()]))
    ]);
    const doc = new DOMParser().parseFromString(markup, 'text/html');
    doc.querySelector('.brand img').src = logo;
    const style = doc.createElement('style');
    style.textContent = css.replace("url('roboto-condensed.ttf')", "url('" + font + "')");
    doc.querySelector('link[rel=stylesheet]').replaceWith(style);
    const app = doc.querySelector('script[src]');
    for (const [id, text] of [['registry-gzip',registry.split(',')[1]], ['seed-source-v2',JSON.stringify(v2)], ['seed-source',JSON.stringify(original)],...savedSources]) {
      const payload = doc.createElement('script');
      payload.type = 'application/octet-stream';
      payload.id = id;
      payload.textContent = text.replace(/</g, '\\u003c');
      app.before(payload);
    }
    app.removeAttribute('src');
    app.textContent = js;
    const url = URL.createObjectURL(new Blob(['<!DOCTYPE html>\n',doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Crop-and-Pesticide-Finder.html';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    status.textContent = 'Offline edition ready.';
  } catch {
    status.textContent = 'The download could not finish. Check your connection and try again.';
  } finally {
    offlineButton.disabled = false;
  }
}
offlineButton.addEventListener('click', getOfflineEdition);
