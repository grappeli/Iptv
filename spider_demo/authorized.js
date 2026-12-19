import { Spider } from "catvod";

// A small, original, read-only source reader for a catalog you control.
const CATALOG = "https://raw.githubusercontent.com/grappeli/Iptv/main/spider_demo/catalog.json";
const MEDIA = /^https:\/\/storage\.googleapis\.com\/gtv-videos-bucket\/sample\/[A-Za-z0-9_-]+\.mp4$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const safeText = (x, max = 200) => typeof x === "string" ? x.replace(/[\u0000-\u001f]/g, " ").slice(0, max) : "";
const card = v => ({vod_id:v.id,vod_name:v.title,vod_pic:"",vod_remarks:v.year});

export default class AuthorizedCatalog extends Spider {
  async loadCatalog() {
    if (this.catalog && Date.now() - this.loadedAt < 60000) return this.catalog;
    const raw = await this.net.json(CATALOG, {timeout:12000, callTimeout:15000, headers:{"Accept":"application/json"}});
    if (!raw || raw.version !== 1 || !Array.isArray(raw.items)) throw new Error("Invalid catalog format");
    const seen = new Set(), seenEpisodes = new Set(), items = [];
    for (const item of raw.items.slice(0,200)) {
      if (!item || typeof item.id !== "string" || !ID.test(item.id) || seen.has(item.id)) continue;
      const title = safeText(item.title);
      if (!title) continue;
      const episodes = [];
      for (const ep of Array.isArray(item.episodes) ? item.episodes.slice(0,100) : []) {
        if (!ep || typeof ep.id !== "string" || !ID.test(ep.id) || seenEpisodes.has(ep.id) || typeof ep.url !== "string" || !MEDIA.test(ep.url)) continue;
        const label = safeText(ep.title,80).replace(/[$#]/g," ");
        if (!label) continue;
        seenEpisodes.add(ep.id);
        episodes.push({id:ep.id,title:label,url:ep.url});
      }
      if (!episodes.length) continue;
      seen.add(item.id);
      items.push({id:item.id, title, category: safeText(item.category,64), year:safeText(item.year,8), description:safeText(item.description,1500), episodes});
    }
    this.catalog = items;
    this.loadedAt = Date.now();
    return items;
  }
  homeContent() { return {class:[{type_id:"open-film",type_name:"授權影片測試"}]}; }
  async homeVideoContent() { return {list:(await this.loadCatalog()).map(card)}; }
  paginate(items, pg) {
    const page = Math.max(1,Math.floor(Number(pg)||1)), size=20;
    return {page,pagecount:Math.max(1,Math.ceil(items.length/size)),limit:size,total:items.length,list:items.slice((page-1)*size,page*size).map(card)};
  }
  async categoryContent(tid, pg) {return this.paginate((await this.loadCatalog()).filter(v=>v.category===tid),pg);}
  async detailContent(ids) {
    const items=await this.loadCatalog();
    return {list:ids.map(id=>items.find(v=>v.id===id)).filter(Boolean).map(v=>({...card(v),vod_content:v.description,vod_play_from:"公開授權測試",vod_play_url:v.episodes.map(e=>e.title+"$"+e.id).join("#")}))};
  }
  async searchContent(key, quick, pg="1") {
    const q=safeText(key).toLowerCase();
    return this.paginate((await this.loadCatalog()).filter(v=>v.title.toLowerCase().includes(q)),pg);
  }
  async playerContent(flag,id) {
    const items=await this.loadCatalog();
    const ep=items.flatMap(v=>v.episodes).find(e=>e.id===id);
    return ep ? {parse:0,url:ep.url} : {parse:0,url:"",msg:"未知或未獲准的影片"};
  }
}
