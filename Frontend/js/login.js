(() => {
  const { $, checkForm, liveClear, busy } = FI;
  if (API.admin.session()) return location.replace("/admin");
  const f = $("#f");
  liveClear(f);
  $("#eye").onclick = () => {
    const t = f.password.type === "password";
    f.password.type = t ? "text" : "password";
    $("#eye i").className = "fa-regular " + (t ? "fa-eye-slash" : "fa-eye");
    $("#eye").setAttribute(
      "aria-label",
      t ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
    );
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    $("#err").classList.add("hide");
    if (!checkForm(f)) return;
    const b = $("button.p", f);
    busy(b, true, "Memeriksa");
    try {
      await API.admin.login(f.username.value.trim(), f.password.value);
      location.href = "/admin";
    } catch (err) {
      $("#err span").textContent = err.message;
      $("#err").classList.remove("hide");
      busy(b, false);
      f.password.value = "";
      f.password.focus();
    }
  };
})();
