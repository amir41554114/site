const SUPABASE_URL = "https://jqieckvydpwyitearyfg.supabase.co";
const SUPABASE_KEY = "sb_publishable_wz7DIMoz1lySeDUZyLb5Aw_Yc-WAxFJ";

const supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;
let activeFriend = null;

// ۱. سیستم ثبت‌نام و ورود
async function signUp() {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;
  const username = document.getElementById("username").value;

  if (!email || !password || !username) {
    return alert("لطفاً تمام فیلدها را پر کنید!");
  }

  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return alert(error.message);

  await supabase.from("profiles").insert([{ id: data.user.id, username }]);
  alert("ثبت‌نام انجام شد! حالا دکمه ورود را بزنید.");
}

async function signIn() {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return alert(error.message);

  currentUser = data.user;
  initApp();
}

async function signOut() {
  await supabase.auth.signOut();
  location.reload();
}

// ۲. مقداردهی اولیه برنامه
async function initApp() {
  document.getElementById("auth-container").classList.add("hidden");
  document.getElementById("app-container").classList.remove("hidden");

  const { data: profile } = await supabase.from("profiles").select("username").eq("id", currentUser.id).single();
  if (profile) {
    document.getElementById("current-username").innerText = profile.username;
  }

  loadFriends();
  listenToMessages();
}

// ۳. مدیریت دوستان
async function sendFriendRequest() {
  const friendUsername = document.getElementById("friend-username").value;
  if (!friendUsername) return alert("نام کاربری دوست را وارد کنید!");

  const { data: targetUser } = await supabase.from("profiles").select("id").eq("username", friendUsername).single();

  if (!targetUser) return alert("کاربری با این نام یافت نشد!");
  if (targetUser.id === currentUser.id) return alert("نمی‌توانید به خودتان درخواست دهید!");

  await supabase.from("friend_requests").insert([
    { sender_id: currentUser.id, receiver_id: targetUser.id, status: "accepted" }
  ]);
  
  alert("دوست با موفقیت اضافه شد!");
  document.getElementById("friend-username").value = "";
  loadFriends();
}

async function loadFriends() {
  const { data: profiles } = await supabase.from("profiles").select("*");
  const list = document.getElementById("friends-list");
  list.innerHTML = "";
  
  if (profiles) {
    profiles.forEach(p => {
      if (p.id !== currentUser.id) {
        const li = document.createElement("li");
        li.innerText = p.username;
        li.onclick = () => selectFriend(p);
        list.appendChild(li);
      }
    });
  }
}

function selectFriend(friend) {
  activeFriend = friend;
  document.getElementById("chat-header").innerText = `چت با ${friend.username}`;
  document.getElementById("input-box").classList.remove("hidden");
  loadMessages();
}

// ۴. چت و ارسال پیام
async function sendMessage() {
  const textInput = document.getElementById("message-text");
  const content = textInput.value;
  if (!content || !activeFriend) return;

  await supabase.from("messages").insert([
    { sender_id: currentUser.id, receiver_id: activeFriend.id, content }
  ]);

  textInput.value = "";
}

async function loadMessages() {
  if (!activeFriend) return;
  const { data: msgs } = await supabase.from("messages")
    .select("*")
    .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${activeFriend.id}),and(sender_id.eq.${activeFriend.id},receiver_id.eq.${currentUser.id})`)
    .order("created_at", { ascending: true });

  const list = document.getElementById("messages-list");
  list.innerHTML = "";
  if (msgs) {
    msgs.forEach(m => {
      const div = document.createElement("div");
      div.className = `msg ${m.sender_id === currentUser.id ? 'sent' : 'received'}`;
      div.innerText = m.content;
      list.appendChild(div);
    });
  }
  list.scrollTop = list.scrollHeight;
}

// ۵. دریافت آنلاین پیام‌ها (Realtime)
function listenToMessages() {
  supabase.channel("public:messages")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, payload => {
      if (activeFriend && (payload.new.sender_id === activeFriend.id || payload.new.sender_id === currentUser.id)) {
        loadMessages();
      }
    })
    .subscribe();
}
