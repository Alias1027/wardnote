(()=>{
  if(window.WardNoteSecureSave)return;
  function attach(event){
    if(event.data!=='wardnote-save-v1'||event.ports.length!==1||(event.source!==null&&event.source!==window))return;
    window.removeEventListener('message',attach);
    const port=event.ports[0];
    let busy=false;
    function send(text,expected){
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{port.onmessage=null;reject(Error('SAVE_TIMEOUT'))},300000);
        port.onmessage=({data})=>{clearTimeout(timer);port.onmessage=null;data===expected?resolve():reject(Error('SAVE_CANCELLED'))};
        port.postMessage(text);
      });
    }
    const save=async(blob,name)=>{
      if(busy||!(blob instanceof Blob)||!blob.size||blob.size>16777216||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,146}\.(wnx|wnpart|wnmanifest)$/.test(name))throw Error('SAVE_UNAVAILABLE');
      busy=true;
      try{
        await send('open:'+blob.size+':'+name,'ready');
        for(let start=0;start<blob.size;start+=32768){
          const bytes=new Uint8Array(await blob.slice(start,start+32768).arrayBuffer());
          await send('data:'+btoa(String.fromCharCode(...bytes)),'next');
        }
        await send('finish','verified');
      }catch(e){
        port.postMessage('cancel');throw e;
      }finally{busy=false}
    };
    Object.defineProperty(window,'WardNoteSecureSave',{value:Object.freeze({save})});
  }
  window.addEventListener('message',attach);
})();
